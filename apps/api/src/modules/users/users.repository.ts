import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import type { ListUsersQuery, RoleCode, UserDTO } from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import {
  branches,
  roles,
  userBranchMemberships,
  userRoles,
  users,
} from '../../db/schema/index.js';

export interface UsersRepository {
  listScoped(
    executor: DbExecutor,
    branchIds: string[],
    query: ListUsersQuery,
  ): Promise<{ rows: UserDTO[]; total: number }>;
  findByIdScoped(
    executor: DbExecutor,
    branchIds: string[],
    userId: string,
  ): Promise<UserDTO | null>;
  findRoleIdByCode(executor: DbExecutor, roleCode: RoleCode): Promise<string | null>;
  findActiveBranchIds(executor: DbExecutor, branchIds: string[]): Promise<string[]>;
  emailExists(executor: DbExecutor, email: string): Promise<boolean>;
  createStaff(
    executor: DbExecutor,
    input: {
      email: string;
      fullName: string;
      phone: string | null;
      passwordHash: string;
      roleId: string;
      branchIds: string[];
      assignedByUserId: string;
    },
  ): Promise<string>;
  updateProfile(
    executor: DbExecutor,
    userId: string,
    patch: { fullName?: string; phone?: string | null },
  ): Promise<void>;
  updateStatus(executor: DbExecutor, userId: string, isActive: boolean): Promise<void>;
  replaceUserRole(
    executor: DbExecutor,
    userId: string,
    roleId: string,
    assignedByUserId: string,
  ): Promise<void>;
}

async function hydrateUsers(
  executor: DbExecutor,
  userRows: Array<{
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    isActive: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>,
): Promise<UserDTO[]> {
  if (userRows.length === 0) return [];
  const ids = userRows.map((u) => u.id);

  const roleRows = await executor
    .select({ userId: userRoles.userId, code: roles.code })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(inArray(userRoles.userId, ids));

  const branchRows = await executor
    .select({ userId: userBranchMemberships.userId, branchId: userBranchMemberships.branchId })
    .from(userBranchMemberships)
    .where(inArray(userBranchMemberships.userId, ids));

  const rolesByUser = new Map<string, RoleCode[]>();
  for (const r of roleRows) {
    const list = rolesByUser.get(r.userId) ?? [];
    list.push(r.code as RoleCode);
    rolesByUser.set(r.userId, list);
  }

  const branchesByUser = new Map<string, string[]>();
  for (const b of branchRows) {
    const list = branchesByUser.get(b.userId) ?? [];
    list.push(b.branchId);
    branchesByUser.set(b.userId, list);
  }

  return userRows.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    isActive: u.isActive,
    roles: rolesByUser.get(u.id) ?? [],
    branchIds: branchesByUser.get(u.id) ?? [],
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  }));
}

export function createUsersRepository(): UsersRepository {
  return {
    async listScoped(executor, branchIds, query) {
      if (branchIds.length === 0) {
        return { rows: [], total: 0 };
      }

      const memberRows = await executor
        .selectDistinct({ userId: userBranchMemberships.userId })
        .from(userBranchMemberships)
        .where(inArray(userBranchMemberships.branchId, branchIds));

      const scopedUserIds = memberRows.map((m) => m.userId);
      if (scopedUserIds.length === 0) {
        return { rows: [], total: 0 };
      }

      const conditions = [inArray(users.id, scopedUserIds)];
      if (query.isActive !== undefined) {
        conditions.push(eq(users.isActive, query.isActive));
      }
      if (query.search) {
        const pattern = `%${query.search}%`;
        const searchCond = or(
          ilike(users.fullName, pattern),
          ilike(users.email, pattern),
          ilike(users.phone, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const whereClause = and(...conditions);
      const offset = (query.page - 1) * query.pageSize;

      const [totalRow] = await executor
        .select({ total: count() })
        .from(users)
        .where(whereClause);

      const userRows = await executor
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.createdAt))
        .limit(query.pageSize)
        .offset(offset);

      return {
        total: Number(totalRow?.total ?? 0),
        rows: await hydrateUsers(executor, userRows),
      };
    },

    async findByIdScoped(executor, branchIds, userId) {
      if (branchIds.length === 0) return null;

      const [membership] = await executor
        .select({ userId: userBranchMemberships.userId })
        .from(userBranchMemberships)
        .where(
          and(
            eq(userBranchMemberships.userId, userId),
            inArray(userBranchMemberships.branchId, branchIds),
          ),
        )
        .limit(1);

      if (!membership) return null;

      const [userRow] = await executor
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!userRow) return null;
      const hydrated = await hydrateUsers(executor, [userRow]);
      return hydrated[0] ?? null;
    },

    async findRoleIdByCode(executor, roleCode) {
      const [row] = await executor
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, roleCode))
        .limit(1);
      return row?.id ?? null;
    },

    async findActiveBranchIds(executor, branchIds) {
      if (branchIds.length === 0) return [];
      const rows = await executor
        .select({ id: branches.id })
        .from(branches)
        .where(and(inArray(branches.id, branchIds), eq(branches.isActive, true)));
      return rows.map((r) => r.id);
    },

    async emailExists(executor, email) {
      const [row] = await executor
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      return Boolean(row);
    },

    async createStaff(executor, input) {
      const [created] = await executor
        .insert(users)
        .values({
          email: input.email,
          fullName: input.fullName,
          phone: input.phone,
          passwordHash: input.passwordHash,
          isActive: true,
        })
        .returning({ id: users.id });

      if (!created) throw new Error('Failed to create staff user.');

      await executor.insert(userRoles).values({
        userId: created.id,
        roleId: input.roleId,
        assignedByUserId: input.assignedByUserId,
      });

      await executor.insert(userBranchMemberships).values(
        input.branchIds.map((branchId, idx) => ({
          userId: created.id,
          branchId,
          isDefault: idx === 0,
        })),
      );

      return created.id;
    },

    async updateProfile(executor, userId, patch) {
      await executor
        .update(users)
        .set({
          ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
          ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
    },

    async updateStatus(executor, userId, isActive) {
      await executor
        .update(users)
        .set({ isActive, updatedAt: new Date() })
        .where(eq(users.id, userId));
    },

    async replaceUserRole(executor, userId, roleId, assignedByUserId) {
      await executor.delete(userRoles).where(eq(userRoles.userId, userId));
      await executor.insert(userRoles).values({
        userId,
        roleId,
        assignedByUserId,
      });
    },
  };
}
