import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import type { BranchDTO, PermissionCode, RoleCode, UserDTO } from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import {
  branches,
  passwordResetTokens,
  permissions,
  rolePermissions,
  roles,
  sessions,
  userBranchMemberships,
  userRoles,
  users,
} from '../../db/schema/index.js';

export interface UserWithCredentials {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  passwordHash: string;
  mustChangePassword: boolean;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  csrfTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface ResolvedUserAccess {
  user: UserDTO;
  permissions: PermissionCode[];
  branches: BranchDTO[];
}

export interface AuthRepository {
  findUserByEmail(executor: DbExecutor, email: string): Promise<UserWithCredentials | null>;
  findUserById(executor: DbExecutor, userId: string): Promise<UserWithCredentials | null>;
  updateLastLogin(executor: DbExecutor, userId: string): Promise<void>;
  updatePasswordHash(executor: DbExecutor, userId: string, passwordHash: string): Promise<void>;
  createSession(
    executor: DbExecutor,
    input: {
      userId: string;
      tokenHash: string;
      csrfTokenHash: string;
      ipAddress: string | null;
      userAgent: string | null;
      expiresAt: Date;
    },
  ): Promise<SessionRecord>;
  findActiveSessionByHash(executor: DbExecutor, tokenHash: string): Promise<SessionRecord | null>;
  touchSession(executor: DbExecutor, sessionId: string): Promise<void>;
  revokeSessionById(executor: DbExecutor, sessionId: string): Promise<void>;
  revokeAllUserSessions(executor: DbExecutor, userId: string, exceptSessionId?: string): Promise<void>;
  resolveUserAccess(executor: DbExecutor, userId: string): Promise<ResolvedUserAccess | null>;
  createPasswordResetToken(
    executor: DbExecutor,
    input: { userId: string; tokenHash: string; expiresAt: Date },
  ): Promise<void>;
  findValidResetTokenByHash(
    executor: DbExecutor,
    tokenHash: string,
  ): Promise<{ id: string; userId: string } | null>;
  markResetTokenUsed(executor: DbExecutor, tokenId: string): Promise<void>;
}

export function createAuthRepository(): AuthRepository {
  return {
    async findUserByEmail(executor, email) {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      return row ?? null;
    },

    async findUserById(executor, userId) {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      return row ?? null;
    },

    async updateLastLogin(executor, userId) {
      await executor
        .update(users)
        .set({ lastLoginAt: new Date(), updatedAt: new Date() })
        .where(eq(users.id, userId));
    },

    async updatePasswordHash(executor, userId, passwordHash) {
      await executor
        .update(users)
        .set({ passwordHash, mustChangePassword: false, updatedAt: new Date() })
        .where(eq(users.id, userId));
    },

    async createSession(executor, input) {
      const [created] = await executor
        .insert(sessions)
        .values({
          userId: input.userId,
          tokenHash: input.tokenHash,
          csrfTokenHash: input.csrfTokenHash,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          expiresAt: input.expiresAt,
        })
        .returning({
          id: sessions.id,
          userId: sessions.userId,
          tokenHash: sessions.tokenHash,
          csrfTokenHash: sessions.csrfTokenHash,
          expiresAt: sessions.expiresAt,
          revokedAt: sessions.revokedAt,
        });
      if (!created) throw new Error('Failed to create session.');
      return created;
    },

    async findActiveSessionByHash(executor, tokenHash) {
      const [row] = await executor
        .select({
          id: sessions.id,
          userId: sessions.userId,
          tokenHash: sessions.tokenHash,
          csrfTokenHash: sessions.csrfTokenHash,
          expiresAt: sessions.expiresAt,
          revokedAt: sessions.revokedAt,
        })
        .from(sessions)
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async touchSession(executor, sessionId) {
      await executor
        .update(sessions)
        .set({ lastSeenAt: new Date() })
        .where(eq(sessions.id, sessionId));
    },

    async revokeSessionById(executor, sessionId) {
      await executor
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, sessionId));
    },

    async revokeAllUserSessions(executor, userId, exceptSessionId) {
      const activeSessions = await executor
        .select({ id: sessions.id })
        .from(sessions)
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

      const idsToRevoke = activeSessions
        .map((s) => s.id)
        .filter((id) => id !== exceptSessionId);

      if (idsToRevoke.length > 0) {
        await executor
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(inArray(sessions.id, idsToRevoke));
      }
    },

    async resolveUserAccess(executor, userId) {
      const [userRow] = await executor
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          mustChangePassword: users.mustChangePassword,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!userRow || !userRow.isActive) return null;

      const roleRows = await executor
        .select({ id: roles.id, code: roles.code })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, userId));

      const roleIds = roleRows.map((r) => r.id);
      const roleCodes = roleRows.map((r) => r.code as RoleCode);

      let permissionCodes: PermissionCode[] = [];
      if (roleIds.length > 0) {
        const permRows = await executor
          .select({ code: permissions.code })
          .from(rolePermissions)
          .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
          .where(inArray(rolePermissions.roleId, roleIds));
        permissionCodes = [...new Set(permRows.map((p) => p.code as PermissionCode))];
      }

      const branchRows = await executor
        .select({
          id: branches.id,
          code: branches.code,
          name: branches.name,
          timezone: branches.timezone,
          isActive: branches.isActive,
        })
        .from(userBranchMemberships)
        .innerJoin(branches, eq(userBranchMemberships.branchId, branches.id))
        .where(and(eq(userBranchMemberships.userId, userId), eq(branches.isActive, true)));

      return {
        user: {
          id: userRow.id,
          email: userRow.email,
          fullName: userRow.fullName,
          phone: userRow.phone,
          isActive: userRow.isActive,
          mustChangePassword: userRow.mustChangePassword,
          roles: roleCodes,
          branchIds: branchRows.map((b) => b.id),
          lastLoginAt: userRow.lastLoginAt ? userRow.lastLoginAt.toISOString() : null,
          createdAt: userRow.createdAt.toISOString(),
          updatedAt: userRow.updatedAt.toISOString(),
        },
        permissions: permissionCodes,
        branches: branchRows,
      };
    },

    async createPasswordResetToken(executor, input) {
      await executor.insert(passwordResetTokens).values({
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      });
    },

    async findValidResetTokenByHash(executor, tokenHash) {
      const [row] = await executor
        .select({
          id: passwordResetTokens.id,
          userId: passwordResetTokens.userId,
        })
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, new Date()),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async markResetTokenUsed(executor, tokenId) {
      await executor
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetTokens.id, tokenId));
    },
  };
}
