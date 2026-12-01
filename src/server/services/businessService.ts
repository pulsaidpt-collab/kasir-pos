import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  branches,
  businesses,
  businessMembers,
  businessModules,
  paymentMethods,
  roles,
  warehouses,
} from '../../db/schema.ts';
import {
  DEFAULT_ROLE_TEMPLATES,
  getBusinessTypeMeta,
  MODULES_CATALOG,
} from '../../shared/businessConfig.ts';

export async function listUserBusinesses(userId: string) {
  try {
    const memberships = await db
      .select({
        memberId: businessMembers.id,
        businessId: businessMembers.businessId,
        status: businessMembers.status,
        roleId: businessMembers.roleId,
        branchAccessMode: businessMembers.branchAccessMode,
        allowedBranchIds: businessMembers.allowedBranchIds,
        allowedWarehouseIds: businessMembers.allowedWarehouseIds,
        allowedModules: businessMembers.allowedModules,
      })
      .from(businessMembers)
      .where(and(eq(businessMembers.userId, userId), eq(businessMembers.status, 'active')));

    if (memberships.length === 0) return [];

    const bizIds = memberships.map((m) => m.businessId);
    const bizRows = await db
      .select()
      .from(businesses)
      .where(and(inArray(businesses.id, bizIds), eq(businesses.isActive, true)))
      .orderBy(desc(businesses.createdAt));

    const roleIds = memberships.map((m) => m.roleId);
    const roleRows = await db.select().from(roles).where(inArray(roles.id, roleIds));
    const modRows = await db.select().from(businessModules).where(inArray(businessModules.businessId, bizIds));
    const branchRows = await db.select().from(branches).where(inArray(branches.businessId, bizIds));
    const warehouseRows = await db.select().from(warehouses).where(inArray(warehouses.businessId, bizIds));

    return bizRows.map((b) => {
      const m = memberships.find((x) => x.businessId === b.id)!;
      const r = roleRows.find((x) => x.id === m.roleId);
      const mods = modRows.filter((x) => x.businessId === b.id && x.isEnabled).map((x) => x.moduleKey);
      const bBranches = branchRows.filter((x) => x.businessId === b.id && x.isActive);
      const bWarehouses = warehouseRows.filter((x) => x.businessId === b.id && x.isActive);
      const isOwner = b.ownerId === userId || Boolean(r?.isProtectedOwner);

      return {
        ...b,
        role: r ? { id: r.id, name: r.name, slug: r.slug, isProtectedOwner: r.isProtectedOwner, permissions: isOwner ? ['*'] : r.permissions } : null,
        isOwner,
        enabledModules: mods,
        allowedModules: m.allowedModules,
        branchAccessMode: m.branchAccessMode,
        branches: isOwner || m.branchAccessMode === 'all'
          ? bBranches
          : bBranches.filter((br) => m.allowedBranchIds.includes(br.id)),
        warehouses: isOwner || m.branchAccessMode === 'all'
          ? bWarehouses
          : bWarehouses.filter((wh) => m.allowedWarehouseIds.length === 0 || m.allowedWarehouseIds.includes(wh.id)),
      };
    });
  } catch (err) {
    console.error('listUserBusinesses failed:', err);
    throw new Error('Gagal memuat daftar usaha.', { cause: err });
  }
}

export interface CreateBusinessInput {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  name: string;
  businessType: string;
  address?: string;
  phone?: string;
  email?: string;
  taxEnabled?: boolean;
  taxRate?: number;
  branchName?: string;
  warehouseName?: string;
  enabledModules?: string[];
}

export async function createBusinessWithDefaults(input: CreateBusinessInput) {
  try {
    const typeMeta = getBusinessTypeMeta(input.businessType);
    const selectedModules = input.enabledModules && input.enabledModules.length > 0
      ? input.enabledModules
      : typeMeta.defaultModules;

    return await db.transaction(async (tx) => {
      const [biz] = await tx
        .insert(businesses)
        .values({
          ownerId: input.ownerId,
          name: input.name,
          businessType: input.businessType,
          address: input.address || 'Indonesia',
          phone: input.phone || '',
          email: input.email || input.ownerEmail,
          taxEnabled: Boolean(input.taxEnabled),
          taxRate: input.taxRate ?? 11,
          receiptHeader: input.name,
        })
        .returning();

      const [mainBranch] = await tx
        .insert(branches)
        .values({
          businessId: biz.id,
          code: 'CBG-01',
          name: input.branchName || 'Cabang Pusat',
          address: input.address || '',
          phone: input.phone || '',
          isMain: true,
        })
        .returning();

      const [mainWarehouse] = await tx
        .insert(warehouses)
        .values({
          businessId: biz.id,
          branchId: mainBranch.id,
          code: 'GDG-01',
          name: input.warehouseName || 'Gudang Utama',
          location: input.branchName || 'Cabang Pusat',
          isDefault: true,
        })
        .returning();

      // Create all business modules records
      const moduleRows = MODULES_CATALOG.map((mod) => ({
        businessId: biz.id,
        moduleKey: mod.key,
        isEnabled: selectedModules.includes(mod.key),
        config: {},
      }));
      await tx.insert(businessModules).values(moduleRows);

      // Create default RBAC roles
      const createdRoles: Array<typeof roles.$inferSelect> = [];
      for (const [slug, tpl] of Object.entries(DEFAULT_ROLE_TEMPLATES)) {
        const [roleRow] = await tx
          .insert(roles)
          .values({
            businessId: biz.id,
            name: tpl.name,
            slug,
            description: tpl.description,
            isSystem: true,
            isProtectedOwner: Boolean(tpl.isProtectedOwner),
            permissions: tpl.permissions,
          })
          .returning();
        createdRoles.push(roleRow);
      }

      const ownerRole = createdRoles.find((r) => r.slug === 'owner')!;
      await tx.insert(businessMembers).values({
        businessId: biz.id,
        userId: input.ownerId,
        invitedEmail: input.ownerEmail,
        name: input.ownerName,
        roleId: ownerRole.id,
        status: 'active',
        branchAccessMode: 'all',
        allowedBranchIds: [],
        allowedWarehouseIds: [],
        allowedModules: null,
      });

      // Default payment methods for Indonesia
      await tx.insert(paymentMethods).values([
        { businessId: biz.id, code: 'CASH', name: 'Tunai', type: 'cash', isActive: true },
        { businessId: biz.id, code: 'QRIS', name: 'QRIS', type: 'qris', isActive: true },
        { businessId: biz.id, code: 'TRANSFER', name: 'Transfer Bank', type: 'bank_transfer', isActive: true },
        { businessId: biz.id, code: 'EWALLET', name: 'E-Wallet (GoPay/OVO/DANA)', type: 'ewallet', isActive: true },
        { businessId: biz.id, code: 'CARD', name: 'Kartu Debit / Kredit', type: 'card', isActive: true },
      ]);

      return { business: biz, branch: mainBranch, warehouse: mainWarehouse };
    });
  } catch (err) {
    console.error('createBusinessWithDefaults failed:', err);
    throw new Error('Gagal membuat profil usaha baru.', { cause: err });
  }
}
