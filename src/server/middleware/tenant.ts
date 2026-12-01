import type { Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  branches,
  businesses,
  businessMembers,
  businessModules,
  roles,
  warehouses,
} from '../../db/schema.ts';
import type { AuthRequest } from './auth.ts';

export interface TenantContext {
  businessId: string;
  business: typeof businesses.$inferSelect;
  member: typeof businessMembers.$inferSelect;
  role: typeof roles.$inferSelect;
  isOwner: boolean;
  permissions: Set<string>;
  enabledModules: Set<string>;
  allowedBranchIds: string[];
  allowedWarehouseIds: string[];
  branchAccessMode: string;
  allowedModulesForUser: string[] | null;
}

export interface TenantRequest extends AuthRequest {
  tenant?: TenantContext;
}

export async function requireBusinessAccess(req: TenantRequest, res: Response, next: NextFunction) {
  if (!req.appUser) {
    return res.status(401).json({ error: 'Autentikasi diperlukan.' });
  }

  const businessId =
    (req.params.businessId as string) ||
    (req.headers['x-business-id'] as string) ||
    (req.query.businessId as string);

  if (!businessId || !/^[0-9a-f-]{36}$/i.test(businessId)) {
    return res.status(400).json({ error: 'ID bisnis tidak valid atau tidak disertakan.' });
  }

  try {
    const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId));
    if (!biz || !biz.isActive) {
      return res.status(404).json({ error: 'Usaha tidak ditemukan atau tidak aktif.' });
    }

    const [member] = await db
      .select()
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, req.appUser.id)));

    if (!member) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses ke usaha ini.' });
    }

    if (member.status !== 'active') {
      return res.status(403).json({ error: 'Akses Anda pada usaha ini sedang dinonaktifkan.' });
    }

    // Check session revocation against Firebase auth_time (seconds)
    if (member.sessionRevokedAt && req.firebaseToken?.auth_time) {
      const revokedEpochSec = Math.floor(new Date(member.sessionRevokedAt).getTime() / 1000);
      if (req.firebaseToken.auth_time < revokedEpochSec) {
        return res.status(401).json({ error: 'Sesi Anda telah dicabut oleh Pemilik Usaha. Silakan masuk ulang.' });
      }
    }

    const [role] = await db.select().from(roles).where(eq(roles.id, member.roleId));
    if (!role) {
      return res.status(403).json({ error: 'Peran pengguna tidak ditemukan.' });
    }

    const modRows = await db
      .select()
      .from(businessModules)
      .where(eq(businessModules.businessId, businessId));

    const enabledModules = new Set(modRows.filter((m) => m.isEnabled).map((m) => m.moduleKey));
    const isOwner = biz.ownerId === req.appUser.id || role.isProtectedOwner;

    let allowedBranchIds = member.allowedBranchIds || [];
    let allowedWarehouseIds = member.allowedWarehouseIds || [];

    if (isOwner || member.branchAccessMode === 'all') {
      const allBranches = await db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.businessId, businessId), eq(branches.isActive, true)));
      allowedBranchIds = allBranches.map((b) => b.id);

      const allWarehouses = await db
        .select({ id: warehouses.id })
        .from(warehouses)
        .where(and(eq(warehouses.businessId, businessId), eq(warehouses.isActive, true)));
      allowedWarehouseIds = allWarehouses.map((w) => w.id);
    }

    const perms = new Set<string>(isOwner ? ['*'] : role.permissions || []);

    req.tenant = {
      businessId,
      business: biz,
      member,
      role,
      isOwner,
      permissions: perms,
      enabledModules,
      allowedBranchIds,
      allowedWarehouseIds,
      branchAccessMode: member.branchAccessMode,
      allowedModulesForUser: member.allowedModules || null,
    };

    next();
  } catch (err) {
    console.error('Tenant access validation error:', err);
    return res.status(500).json({ error: 'Gagal memverifikasi akses bisnis.' });
  }
}

export function hasPermission(ctx: TenantContext, permission: string): boolean {
  if (ctx.isOwner || ctx.permissions.has('*')) return true;
  return ctx.permissions.has(permission);
}

export function hasModuleAccess(ctx: TenantContext, moduleKey: string): boolean {
  if (!ctx.enabledModules.has(moduleKey)) return false;
  if (ctx.isOwner || ctx.allowedModulesForUser === null) return true;
  return ctx.allowedModulesForUser.includes(moduleKey);
}

export function requirePermission(permission: string) {
  return (req: TenantRequest, res: Response, next: NextFunction) => {
    if (!req.tenant) {
      return res.status(403).json({ error: 'Konteks bisnis tidak valid.' });
    }
    if (!hasPermission(req.tenant, permission)) {
      return res.status(403).json({ error: `Anda tidak memiliki izin untuk tindakan ini (${permission}).` });
    }
    next();
  };
}

export function requireModule(moduleKey: string) {
  return (req: TenantRequest, res: Response, next: NextFunction) => {
    if (!req.tenant) {
      return res.status(403).json({ error: 'Konteks bisnis tidak valid.' });
    }
    if (!hasModuleAccess(req.tenant, moduleKey)) {
      return res.status(403).json({ error: `Modul ${moduleKey} tidak aktif atau tidak diizinkan untuk akun Anda.` });
    }
    next();
  };
}

export function assertBranchAccess(ctx: TenantContext, branchId: string): boolean {
  if (ctx.isOwner || ctx.branchAccessMode === 'all') return true;
  return ctx.allowedBranchIds.includes(branchId);
}

export function assertWarehouseAccess(ctx: TenantContext, warehouseId: string): boolean {
  if (ctx.isOwner || ctx.branchAccessMode === 'all') return true;
  if (ctx.allowedWarehouseIds.length === 0) return true;
  return ctx.allowedWarehouseIds.includes(warehouseId);
}

export async function writeAuditLog(params: {
  businessId?: string | null;
  branchId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      businessId: params.businessId || null,
      branchId: params.branchId || null,
      actorId: params.actorId || null,
      actorName: params.actorName || null,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId || null,
      metadata: params.metadata || {},
      ipAddress: params.ipAddress || null,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
