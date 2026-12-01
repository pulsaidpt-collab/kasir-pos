import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  businesses,
  businessMembers,
  employees,
  loginHistory,
  roles,
  users,
} from '../../db/schema.ts';

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export async function listBusinessUsersAndRoles(businessId: string) {
  try {
    const [memberRows, roleRows, employeeRows, userRows] = await Promise.all([
      db.select().from(businessMembers).where(eq(businessMembers.businessId, businessId)).orderBy(desc(businessMembers.createdAt)),
      db.select().from(roles).where(eq(roles.businessId, businessId)),
      db.select().from(employees).where(eq(employees.businessId, businessId)),
      db.select({ id: users.id, email: users.email, name: users.name, lastLoginAt: users.lastLoginAt }).from(users),
    ]);

    const enrichedMembers = memberRows.map((m) => {
      const role = roleRows.find((r) => r.id === m.roleId);
      const linkedUser = m.userId ? userRows.find((u) => u.id === m.userId) : null;
      return {
        id: m.id,
        businessId: m.businessId,
        userId: m.userId,
        name: m.name,
        username: m.username || '',
        email: linkedUser?.email || m.invitedEmail || '',
        phone: m.phone || '',
        roleId: m.roleId,
        roleName: role?.name || 'Pegawai',
        roleSlug: role?.slug || 'staff',
        isProtectedOwner: Boolean(role?.isProtectedOwner),
        status: m.status,
        branchAccessMode: m.branchAccessMode,
        allowedBranchIds: m.allowedBranchIds,
        allowedWarehouseIds: m.allowedWarehouseIds,
        allowedModules: m.allowedModules,
        hasPin: Boolean(m.pinHash),
        lastLoginAt: linkedUser?.lastLoginAt || m.lastActiveAt || null,
        createdAt: m.createdAt,
      };
    });

    return { members: enrichedMembers, roles: roleRows, employees: employeeRows };
  } catch (err) {
    console.error('listBusinessUsersAndRoles failed:', err);
    throw new Error('Gagal memuat data pengguna dan peran.', { cause: err });
  }
}

export async function inviteOrCreateMember(input: {
  businessId: string;
  actorId: string;
  actorName: string;
  name: string;
  email: string;
  username?: string;
  phone?: string;
  roleId: string;
  branchAccessMode?: string;
  allowedBranchIds?: string[];
  allowedWarehouseIds?: string[];
  allowedModules?: string[] | null;
  pin?: string;
}) {
  try {
    const email = input.email.trim().toLowerCase();
    const [role] = await db
      .select()
      .from(roles)
      .where(and(eq(roles.id, input.roleId), eq(roles.businessId, input.businessId)));
    if (!role) throw new Error('Peran tidak valid.');
    if (role.isProtectedOwner) {
      throw new Error('Peran Owner tidak dapat diberikan ke anggota lain.');
    }

    const [existingUser] = await db.select().from(users).where(eq(users.email, email));

    const [existingMember] = await db
      .select()
      .from(businessMembers)
      .where(
        and(
          eq(businessMembers.businessId, input.businessId),
          eq(businessMembers.invitedEmail, email)
        )
      );
    if (existingMember) {
      throw new Error('Email ini sudah terdaftar pada usaha Anda.');
    }

    const [member] = await db
      .insert(businessMembers)
      .values({
        businessId: input.businessId,
        userId: existingUser?.id || null,
        invitedEmail: email,
        name: input.name,
        username: input.username || email.split('@')[0],
        phone: input.phone || null,
        roleId: role.id,
        pinHash: input.pin ? hashPin(input.pin) : null,
        status: existingUser ? 'active' : 'invited',
        branchAccessMode: input.branchAccessMode || 'all',
        allowedBranchIds: input.allowedBranchIds || [],
        allowedWarehouseIds: input.allowedWarehouseIds || [],
        allowedModules: input.allowedModules ?? null,
      })
      .returning();

    await db.insert(auditLogs).values({
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: 'user_create',
      entity: 'business_member',
      entityId: member.id,
      metadata: { email, roleName: role.name, status: member.status },
    });

    return member;
  } catch (err: any) {
    console.error('inviteOrCreateMember failed:', err);
    throw new Error(err?.message || 'Gagal menambahkan pengguna.', { cause: err });
  }
}

export async function updateMemberAccess(input: {
  businessId: string;
  memberId: string;
  actorId: string;
  actorName: string;
  actorIsOwner: boolean;
  name?: string;
  username?: string;
  phone?: string;
  roleId?: string;
  status?: 'active' | 'inactive' | 'suspended';
  branchAccessMode?: string;
  allowedBranchIds?: string[];
  allowedWarehouseIds?: string[];
  allowedModules?: string[] | null;
  pin?: string;
  revokeSession?: boolean;
}) {
  try {
    const [biz] = await db.select().from(businesses).where(eq(businesses.id, input.businessId));
    const [target] = await db
      .select()
      .from(businessMembers)
      .where(and(eq(businessMembers.id, input.memberId), eq(businessMembers.businessId, input.businessId)));
    if (!target || !biz) throw new Error('Pengguna tidak ditemukan.');

    const [targetRole] = await db.select().from(roles).where(eq(roles.id, target.roleId));
    const targetIsOwner = target.userId === biz.ownerId || Boolean(targetRole?.isProtectedOwner);

    if (targetIsOwner) {
      if (!input.actorIsOwner) {
        throw new Error('Admin biasa tidak diperbolehkan mengubah akun Owner.');
      }
      if (input.status && input.status !== 'active') {
        throw new Error('Pemilik akun (Owner) tidak dapat dinonaktifkan.');
      }
      if (input.roleId && input.roleId !== target.roleId) {
        throw new Error('Peran Owner tidak dapat diturunkan.');
      }
    }

    if (input.roleId && input.roleId !== target.roleId) {
      const [newRole] = await db
        .select()
        .from(roles)
        .where(and(eq(roles.id, input.roleId), eq(roles.businessId, input.businessId)));
      if (!newRole) throw new Error('Peran tujuan tidak ditemukan.');
      if (newRole.isProtectedOwner && !input.actorIsOwner) {
        throw new Error('Tidak memiliki izin menetapkan peran Owner.');
      }
    }

    const updateSet: Partial<typeof businessMembers.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.name !== undefined) updateSet.name = input.name;
    if (input.username !== undefined) updateSet.username = input.username;
    if (input.phone !== undefined) updateSet.phone = input.phone;
    if (input.roleId !== undefined) updateSet.roleId = input.roleId;
    if (input.status !== undefined) {
      updateSet.status = input.status;
      if (input.status !== 'active') {
        updateSet.sessionRevokedAt = new Date();
      }
    }
    if (input.branchAccessMode !== undefined) updateSet.branchAccessMode = input.branchAccessMode;
    if (input.allowedBranchIds !== undefined) updateSet.allowedBranchIds = input.allowedBranchIds;
    if (input.allowedWarehouseIds !== undefined) updateSet.allowedWarehouseIds = input.allowedWarehouseIds;
    if (input.allowedModules !== undefined) updateSet.allowedModules = input.allowedModules;
    if (input.pin) updateSet.pinHash = hashPin(input.pin);
    if (input.revokeSession) updateSet.sessionRevokedAt = new Date();

    const [updated] = await db
      .update(businessMembers)
      .set(updateSet)
      .where(eq(businessMembers.id, target.id))
      .returning();

    await db.insert(auditLogs).values({
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: input.revokeSession ? 'session_revoke' : 'user_update',
      entity: 'business_member',
      entityId: target.id,
      metadata: {
        status: updated.status,
        roleId: updated.roleId,
        branchAccessMode: updated.branchAccessMode,
      },
    });

    return updated;
  } catch (err: any) {
    console.error('updateMemberAccess failed:', err);
    throw new Error(err?.message || 'Gagal memperbarui akses pengguna.', { cause: err });
  }
}

export async function createOrUpdateCustomRole(input: {
  businessId: string;
  actorId: string;
  actorName: string;
  roleId?: string;
  name: string;
  description?: string;
  permissions: string[];
}) {
  try {
    if (input.roleId) {
      const [existing] = await db
        .select()
        .from(roles)
        .where(and(eq(roles.id, input.roleId), eq(roles.businessId, input.businessId)));
      if (!existing) throw new Error('Peran tidak ditemukan.');
      if (existing.isProtectedOwner) {
        throw new Error('Peran Owner dilindungi dan selalu memiliki akses penuh.');
      }
      const [updated] = await db
        .update(roles)
        .set({
          name: input.name,
          description: input.description || existing.description,
          permissions: input.permissions,
          updatedAt: new Date(),
        })
        .where(eq(roles.id, existing.id))
        .returning();

      await db.insert(auditLogs).values({
        businessId: input.businessId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: 'role_update',
        entity: 'role',
        entityId: updated.id,
        metadata: { name: updated.name, permissionCount: input.permissions.length },
      });
      return updated;
    }

    const slug = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString().slice(-4)}`;
    const [created] = await db
      .insert(roles)
      .values({
        businessId: input.businessId,
        name: input.name,
        slug,
        description: input.description || '',
        isSystem: false,
        isProtectedOwner: false,
        permissions: input.permissions,
      })
      .returning();

    await db.insert(auditLogs).values({
      businessId: input.businessId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: 'role_create',
      entity: 'role',
      entityId: created.id,
      metadata: { name: created.name, permissionCount: input.permissions.length },
    });

    return created;
  } catch (err: any) {
    console.error('createOrUpdateCustomRole failed:', err);
    throw new Error(err?.message || 'Gagal menyimpan peran.', { cause: err });
  }
}

export async function listAuditAndLoginLogs(businessId: string) {
  try {
    const [audits, members] = await Promise.all([
      db.select().from(auditLogs).where(eq(auditLogs.businessId, businessId)).orderBy(desc(auditLogs.createdAt)).limit(100),
      db.select().from(businessMembers).where(eq(businessMembers.businessId, businessId)),
    ]);

    const memberUserIds = members.map((m) => m.userId).filter(Boolean) as string[];
    const allLogins = await db.select().from(loginHistory).orderBy(desc(loginHistory.createdAt)).limit(100);
    const filteredLogins = allLogins.filter((l) => memberUserIds.includes(l.userId));

    return { auditLogs: audits, loginHistory: filteredLogins };
  } catch (err) {
    console.error('listAuditAndLoginLogs failed:', err);
    throw new Error('Gagal memuat log audit dan riwayat masuk.', { cause: err });
  }
}
