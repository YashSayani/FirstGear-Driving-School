import {
  ERROR_CODES,
  ROLES,
  type CreateStaffInput,
  type ListUsersQuery,
  type PaginatedResponse,
  type UpdateStaffInput,
  type UpdateStaffRoleInput,
  type UpdateStaffStatusInput,
  type UserDTO,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { AppError, conflictError, forbiddenError, notFoundError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/security.js';
import type { AuthContext } from '../../types/express.js';
import type { AuditService } from '../audit/audit.service.js';
import type { AuthRepository } from '../auth/auth.repository.js';
import type { UsersRepository } from './users.repository.js';

export interface UsersService {
  list(auth: AuthContext, query: ListUsersQuery): Promise<PaginatedResponse<UserDTO>>;
  getById(auth: AuthContext, userId: string): Promise<UserDTO>;
  createStaff(auth: AuthContext, input: CreateStaffInput, requestId: string): Promise<UserDTO>;
  updateProfile(
    auth: AuthContext,
    userId: string,
    input: UpdateStaffInput,
    requestId: string,
  ): Promise<UserDTO>;
  updateStatus(
    auth: AuthContext,
    userId: string,
    input: UpdateStaffStatusInput,
    requestId: string,
  ): Promise<UserDTO>;
  updateRole(
    auth: AuthContext,
    userId: string,
    input: UpdateStaffRoleInput,
    requestId: string,
  ): Promise<UserDTO>;
}

export function createUsersService(
  db: DbClient,
  usersRepo: UsersRepository,
  authRepo: AuthRepository,
  auditService: AuditService,
): UsersService {
  return {
    async list(auth, query) {
      const { rows, total } = await usersRepo.listScoped(db, auth.branchIds, query);
      return {
        data: rows,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        },
      };
    },

    async getById(auth, userId) {
      const user = await usersRepo.findByIdScoped(db, auth.branchIds, userId);
      if (!user) {
        // Do not leak whether a user exists in another branch
        throw notFoundError('User not found.');
      }
      return user;
    },

    async createStaff(auth, input, requestId) {
      // Enforce branch scope: actor may only assign users to branches within their own scope
      const uniqueBranchIds = [...new Set(input.branchIds)];
      for (const branchId of uniqueBranchIds) {
        if (!auth.branchIds.includes(branchId)) {
          throw forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'You cannot assign a staff account to a branch outside your scope.',
          );
        }
      }

      const activeBranchIds = await usersRepo.findActiveBranchIds(db, uniqueBranchIds);
      if (activeBranchIds.length !== uniqueBranchIds.length) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'One or more branches are invalid.');
      }

      const roleId = await usersRepo.findRoleIdByCode(db, input.roleCode);
      if (!roleId) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Selected role does not exist.');
      }

      if (await usersRepo.emailExists(db, input.email)) {
        throw conflictError(
          ERROR_CODES.DUPLICATE_RESOURCE,
          'An account with this email address already exists.',
        );
      }

      const passwordHash = await hashPassword(input.password);

      const createdUser = await db.transaction(async (tx) => {
        const userId = await usersRepo.createStaff(tx, {
          email: input.email,
          fullName: input.fullName,
          phone: input.phone ?? null,
          passwordHash,
          roleId,
          branchIds: uniqueBranchIds,
          assignedByUserId: auth.userId,
        });

        await auditService.record(
          {
            branchId: uniqueBranchIds[0] ?? null,
            actorUserId: auth.userId,
            action: 'user.staff_created',
            targetType: 'user',
            targetId: userId,
            outcome: 'SUCCESS',
            requestId,
            afterSummary: {
              email: input.email,
              fullName: input.fullName,
              roleCode: input.roleCode,
              branchIds: uniqueBranchIds,
            },
          },
          tx,
        );

        const hydrated = await usersRepo.findByIdScoped(tx, auth.branchIds, userId);
        if (!hydrated) throw new Error('Created user could not be reloaded.');
        return hydrated;
      });

      return createdUser;
    },

    async updateProfile(auth, userId, input, requestId) {
      const existing = await usersRepo.findByIdScoped(db, auth.branchIds, userId);
      if (!existing) {
        throw notFoundError('User not found.');
      }

      return db.transaction(async (tx) => {
        await usersRepo.updateProfile(tx, userId, {
          fullName: input.fullName,
          phone: input.phone,
        });

        const updated = await usersRepo.findByIdScoped(tx, auth.branchIds, userId);
        if (!updated) throw notFoundError('User not found.');

        await auditService.record(
          {
            branchId: existing.branchIds[0] ?? auth.branchIds[0] ?? null,
            actorUserId: auth.userId,
            action: 'user.profile_updated',
            targetType: 'user',
            targetId: userId,
            outcome: 'SUCCESS',
            requestId,
            beforeSummary: { fullName: existing.fullName, phone: existing.phone },
            afterSummary: { fullName: updated.fullName, phone: updated.phone },
          },
          tx,
        );

        return updated;
      });
    },

    async updateStatus(auth, userId, input, requestId) {
      if (auth.userId === userId && !input.isActive) {
        throw conflictError(
          ERROR_CODES.INVALID_STATE_TRANSITION,
          'You cannot deactivate your own account.',
        );
      }

      const existing = await usersRepo.findByIdScoped(db, auth.branchIds, userId);
      if (!existing) {
        throw notFoundError('User not found.');
      }

      return db.transaction(async (tx) => {
        await usersRepo.updateStatus(tx, userId, input.isActive);

        // Immediately revoke all active sessions when deactivating an account
        if (!input.isActive) {
          await authRepo.revokeAllUserSessions(tx, userId);
        }

        const updated = await usersRepo.findByIdScoped(tx, auth.branchIds, userId);
        if (!updated) throw notFoundError('User not found.');

        await auditService.record(
          {
            branchId: existing.branchIds[0] ?? auth.branchIds[0] ?? null,
            actorUserId: auth.userId,
            action: input.isActive ? 'user.reactivated' : 'user.deactivated',
            targetType: 'user',
            targetId: userId,
            outcome: 'SUCCESS',
            requestId,
            beforeSummary: { isActive: existing.isActive },
            afterSummary: { isActive: updated.isActive, reason: input.reason ?? null },
          },
          tx,
        );

        return updated;
      });
    },

    async updateRole(auth, userId, input, requestId) {
      if (auth.userId === userId && input.roleCode !== ROLES.ADMIN) {
        throw conflictError(
          ERROR_CODES.INVALID_STATE_TRANSITION,
          'You cannot remove your own Admin role.',
        );
      }

      const existing = await usersRepo.findByIdScoped(db, auth.branchIds, userId);
      if (!existing) {
        throw notFoundError('User not found.');
      }

      const roleId = await usersRepo.findRoleIdByCode(db, input.roleCode);
      if (!roleId) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Selected role does not exist.');
      }

      return db.transaction(async (tx) => {
        await usersRepo.replaceUserRole(tx, userId, roleId, auth.userId);
        // SECURITY.md §3: invalidate active sessions immediately after privilege changes
        await authRepo.revokeAllUserSessions(tx, userId);

        const updated = await usersRepo.findByIdScoped(tx, auth.branchIds, userId);
        if (!updated) throw notFoundError('User not found.');

        await auditService.record(
          {
            branchId: existing.branchIds[0] ?? auth.branchIds[0] ?? null,
            actorUserId: auth.userId,
            action: 'user.role_updated',
            targetType: 'user',
            targetId: userId,
            outcome: 'SUCCESS',
            requestId,
            beforeSummary: { roles: existing.roles },
            afterSummary: { roles: updated.roles },
          },
          tx,
        );

        return updated;
      });
    },
  };
}
