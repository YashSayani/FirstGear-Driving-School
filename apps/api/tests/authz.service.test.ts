import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ERROR_CODES,
  ROLES,
  type UserDTO,
} from '@firstgear/shared';
import type { NextFunction, Request, Response } from 'express';
import { assertBranchScope, createAuthMiddleware } from '../src/middleware/auth.js';
import { deriveCsrfToken } from '../src/modules/auth/auth.service.js';
import { generateOpaqueToken, hashToken } from '../src/lib/security.js';
import type { AuthContext } from '../src/types/express.js';
import { createUsersService } from '../src/modules/users/users.service.js';
import type { DbClient } from '../src/db/index.js';
import type { UsersRepository } from '../src/modules/users/users.repository.js';
import type { AuthRepository } from '../src/modules/auth/auth.repository.js';
import type { AuditService } from '../src/modules/audit/audit.service.js';

function makeAuthContext(overrides: Partial<AuthContext> = {}): AuthContext {
  const rawSessionToken = generateOpaqueToken(32);
  const csrfToken = deriveCsrfToken(rawSessionToken);
  const user: UserDTO = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@firstgear.in',
    fullName: 'Branch Admin',
    phone: null,
    isActive: true,
    roles: [ROLES.ADMIN],
    branchIds: ['aaaa1111-1111-4111-8111-111111111111'],
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  return {
    sessionId: 'sess-1',
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    user,
    roles: user.roles,
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.ADMIN]],
    branchIds: [...user.branchIds],
    branches: [
      {
        id: 'aaaa1111-1111-4111-8111-111111111111',
        code: 'PUNE-MAIN',
        name: 'FirstGear Pune Main',
        timezone: 'Asia/Kolkata',
        isActive: true,
      },
    ],
    csrfTokenHash: hashToken(csrfToken),
    rawSessionToken,
    ...overrides,
  };
}

describe('CSRF and permission middleware', () => {
  it('blocks state-changing request when CSRF token is missing or invalid', () => {
    const auth = makeAuthContext();
    const { requireCsrf } = createAuthMiddleware('fg_session', {
      resolveSession: vi.fn(),
    } as never);

    const makeReq = (csrfHeader?: string) =>
      ({
        method: 'POST',
        auth,
        header: (name: string) => (name.toLowerCase() === 'x-csrf-token' ? csrfHeader : undefined),
      }) as unknown as Request;

    const nextMissing = vi.fn();
    requireCsrf(makeReq(undefined), {} as Response, nextMissing as unknown as NextFunction);
    expect(nextMissing.mock.calls[0]?.[0]).toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.CSRF_INVALID,
    });

    const nextWrong = vi.fn();
    requireCsrf(
      makeReq('wrong-csrf-token-value-123456'),
      {} as Response,
      nextWrong as unknown as NextFunction,
    );
    expect(nextWrong.mock.calls[0]?.[0]).toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.CSRF_INVALID,
    });

    const validCsrf = deriveCsrfToken(auth.rawSessionToken);
    const nextOk = vi.fn();
    requireCsrf(makeReq(validCsrf), {} as Response, nextOk as unknown as NextFunction);
    expect(nextOk.mock.calls[0]?.[0]).toBeUndefined();
  });

  it('denies cross-branch access via assertBranchScope', () => {
    expect(() =>
      assertBranchScope(
        ['aaaa1111-1111-4111-8111-111111111111'],
        'bbbb2222-2222-4222-8222-222222222222',
      ),
    ).toThrow(/branch/i);
  });

  it('denies receptionist access to admin permissions', () => {
    const receptionistAuth = makeAuthContext({
      roles: [ROLES.RECEPTIONIST],
      permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.RECEPTIONIST]],
    });
    const { requirePermission } = createAuthMiddleware('fg_session', {
      resolveSession: vi.fn(),
    } as never);

    const next = vi.fn();
    requirePermission('user.manage')(
      { auth: receptionistAuth } as unknown as Request,
      {} as Response,
      next as unknown as NextFunction,
    );
    expect(next.mock.calls[0]?.[0]).toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  });
});

describe('users service security invariants', () => {
  it('blocks creating staff in a branch outside actor scope', async () => {
    const adminAuth = makeAuthContext();
    const service = createUsersService(
      {} as DbClient,
      {} as UsersRepository,
      {} as AuthRepository,
      { record: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.createStaff(
        adminAuth,
        {
          email: 'staff@firstgear.in',
          fullName: 'Other Branch Staff',
          password: 'StrongPassword1',
          roleCode: ROLES.RECEPTIONIST,
          branchIds: ['bbbb2222-2222-4222-8222-222222222222'],
        },
        'req-1',
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  });

  it('prevents an admin from deactivating their own account', async () => {
    const adminAuth = makeAuthContext();
    const service = createUsersService(
      {} as DbClient,
      {} as UsersRepository,
      {} as AuthRepository,
      { record: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.updateStatus(adminAuth, adminAuth.userId, { isActive: false }, 'req-2'),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: ERROR_CODES.INVALID_STATE_TRANSITION,
    });
  });

  it('revokes all active sessions immediately when deactivating another user', async () => {
    const adminAuth = makeAuthContext();
    const targetId = '22222222-2222-4222-8222-222222222222';
    const existingTarget: UserDTO = {
      ...adminAuth.user,
      id: targetId,
      email: 'instructor@firstgear.in',
      roles: [ROLES.INSTRUCTOR],
      isActive: true,
    };

    const revokeAllUserSessions = vi.fn().mockResolvedValue(undefined);
    const updateStatus = vi.fn().mockResolvedValue(undefined);
    const record = vi.fn().mockResolvedValue(undefined);

    const mockTx = {};
    const mockDb = {
      transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    } as unknown as DbClient;

    const mockUsersRepo = {
      findByIdScoped: vi
        .fn()
        .mockResolvedValueOnce(existingTarget)
        .mockResolvedValueOnce({ ...existingTarget, isActive: false }),
      updateStatus,
    } as unknown as UsersRepository;

    const mockAuthRepo = { revokeAllUserSessions } as unknown as AuthRepository;

    const service = createUsersService(mockDb, mockUsersRepo, mockAuthRepo, {
      record,
      list: vi.fn(),
    });

    const updated = await service.updateStatus(
      adminAuth,
      targetId,
      { isActive: false, reason: 'Left school' },
      'req-3',
    );

    expect(updated.isActive).toBe(false);
    expect(updateStatus).toHaveBeenCalledWith(mockTx, targetId, false);
    expect(revokeAllUserSessions).toHaveBeenCalledWith(mockTx, targetId);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'user.deactivated',
        targetId,
        outcome: 'SUCCESS',
      }),
      mockTx,
    );
  });

  it('prevents an admin from removing their own ADMIN role', async () => {
    const adminAuth = makeAuthContext();
    const service = createUsersService(
      {} as DbClient,
      {} as UsersRepository,
      {} as AuthRepository,
      { record: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.updateRole(
        adminAuth,
        adminAuth.userId,
        { roleCode: ROLES.RECEPTIONIST },
        'req-self-role',
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: ERROR_CODES.INVALID_STATE_TRANSITION,
    });
  });

  it('revokes active sessions and audits when changing another staff member role', async () => {
    const adminAuth = makeAuthContext();
    const targetId = '33333333-3333-4333-8333-333333333333';
    const existingTarget: UserDTO = {
      ...adminAuth.user,
      id: targetId,
      email: 'desk@firstgear.in',
      roles: [ROLES.RECEPTIONIST],
    };

    const replaceUserRole = vi.fn().mockResolvedValue(undefined);
    const revokeAllUserSessions = vi.fn().mockResolvedValue(undefined);
    const record = vi.fn().mockResolvedValue(undefined);
    const mockTx = {};

    const service = createUsersService(
      { transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)) } as unknown as DbClient,
      {
        findByIdScoped: vi
          .fn()
          .mockResolvedValueOnce(existingTarget)
          .mockResolvedValueOnce({ ...existingTarget, roles: [ROLES.INSTRUCTOR] }),
        findRoleIdByCode: vi.fn().mockResolvedValue('role-instructor-id'),
        replaceUserRole,
      } as unknown as UsersRepository,
      { revokeAllUserSessions } as unknown as AuthRepository,
      { record, list: vi.fn() },
    );

    const updated = await service.updateRole(
      adminAuth,
      targetId,
      { roleCode: ROLES.INSTRUCTOR },
      'req-role-change',
    );

    expect(updated.roles).toEqual([ROLES.INSTRUCTOR]);
    expect(replaceUserRole).toHaveBeenCalledWith(mockTx, targetId, 'role-instructor-id', adminAuth.userId);
    expect(revokeAllUserSessions).toHaveBeenCalledWith(mockTx, targetId);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'user.role_updated',
        targetId,
        outcome: 'SUCCESS',
      }),
      mockTx,
    );
  });
});
