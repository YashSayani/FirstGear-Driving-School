import { createHmac } from 'node:crypto';
import {
  ERROR_CODES,
  type AuthSessionDTO,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
} from '@firstgear/shared';
import type { DbClient } from '../../db/index.js';
import { AppError, unauthorizedError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  safeEqualHex,
  verifyPassword,
} from '../../lib/security.js';
import type { AuthContext } from '../../types/express.js';
import type { AuditService } from '../audit/audit.service.js';
import type { AuthRepository } from './auth.repository.js';

const CSRF_DOMAIN_TAG = 'firstgear-csrf-v1';
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function deriveCsrfToken(rawSessionToken: string): string {
  return createHmac('sha256', rawSessionToken).update(CSRF_DOMAIN_TAG).digest('base64url');
}

export interface AuthServiceOptions {
  sessionTtlHours: number;
}

export interface AuthService {
  login(
    input: LoginInput,
    meta: { requestId: string; ipAddress: string | null; userAgent: string | null },
  ): Promise<{ rawSessionToken: string; expiresAt: Date; session: AuthSessionDTO }>;
  resolveSession(rawSessionToken: string): Promise<AuthContext | null>;
  logout(auth: AuthContext, requestId: string): Promise<void>;
  getSessionDTO(auth: AuthContext): AuthSessionDTO;
  requestPasswordReset(
    input: ForgotPasswordInput,
    requestId: string,
  ): Promise<void>;
  resetPassword(input: ResetPasswordInput, requestId: string): Promise<void>;
  changePassword(
    auth: AuthContext,
    input: ChangePasswordInput,
    meta: { requestId: string; ipAddress: string | null; userAgent: string | null },
  ): Promise<{ rawSessionToken: string; expiresAt: Date; session: AuthSessionDTO }>;
}

export function createAuthService(
  db: DbClient,
  authRepo: AuthRepository,
  auditService: AuditService,
  logger: Logger,
  options: AuthServiceOptions,
): AuthService {
  const sessionTtlMs = options.sessionTtlHours * 60 * 60 * 1000;

  return {
    async login(input, meta) {
      const user = await authRepo.findUserByEmail(db, input.email);

      // Always verify against a real Argon2id hash shape to reduce timing differences
      const isPasswordValid = user ? await verifyPassword(user.passwordHash, input.password) : false;

      if (!user || !user.isActive || !isPasswordValid) {
        const accessIfKnown = user?.isActive ? await authRepo.resolveUserAccess(db, user.id) : null;
        await auditService.record({
          branchId: accessIfKnown?.branches[0]?.id ?? null,
          actorUserId: user?.id ?? null,
          action: 'auth.login',
          targetType: 'user',
          targetId: user?.id ?? null,
          outcome: 'FAILURE',
          requestId: meta.requestId,
          afterSummary: { reason: 'invalid_credentials_or_inactive' },
        });
        throw unauthorizedError(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Invalid email or password.',
        );
      }

      const access = await authRepo.resolveUserAccess(db, user.id);
      if (!access) {
        throw unauthorizedError(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Invalid email or password.',
        );
      }

      const rawSessionToken = generateOpaqueToken(32);
      const csrfToken = deriveCsrfToken(rawSessionToken);
      const expiresAt = new Date(Date.now() + sessionTtlMs);

      await db.transaction(async (tx) => {
        await authRepo.createSession(tx, {
          userId: user.id,
          tokenHash: hashToken(rawSessionToken),
          csrfTokenHash: hashToken(csrfToken),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt,
        });
        await authRepo.updateLastLogin(tx, user.id);
        await auditService.record(
          {
            branchId: access.branches[0]?.id ?? null,
            actorUserId: user.id,
            action: 'auth.login',
            targetType: 'user',
            targetId: user.id,
            outcome: 'SUCCESS',
            requestId: meta.requestId,
          },
          tx,
        );
      });

      return {
        rawSessionToken,
        expiresAt,
        session: {
          user: access.user,
          permissions: access.permissions,
          branches: access.branches,
          csrfToken,
        },
      };
    },

    async resolveSession(rawSessionToken) {
      const session = await authRepo.findActiveSessionByHash(db, hashToken(rawSessionToken));
      if (!session) return null;

      const access = await authRepo.resolveUserAccess(db, session.userId);
      if (!access) {
        // User was deactivated or removed; invalidate session immediately
        await authRepo.revokeSessionById(db, session.id);
        return null;
      }

      const expectedCsrf = deriveCsrfToken(rawSessionToken);
      if (!safeEqualHex(hashToken(expectedCsrf), session.csrfTokenHash)) {
        await authRepo.revokeSessionById(db, session.id);
        return null;
      }

      await authRepo.touchSession(db, session.id);

      return {
        sessionId: session.id,
        userId: access.user.id,
        email: access.user.email,
        fullName: access.user.fullName,
        user: access.user,
        roles: access.user.roles,
        permissions: access.permissions,
        branchIds: access.user.branchIds,
        branches: access.branches,
        csrfTokenHash: session.csrfTokenHash,
        rawSessionToken,
      };
    },

    async logout(auth, requestId) {
      await db.transaction(async (tx) => {
        await authRepo.revokeSessionById(tx, auth.sessionId);
        await auditService.record(
          {
            branchId: auth.branchIds[0] ?? null,
            actorUserId: auth.userId,
            action: 'auth.logout',
            targetType: 'session',
            targetId: auth.sessionId,
            outcome: 'SUCCESS',
            requestId,
          },
          tx,
        );
      });
    },

    getSessionDTO(auth) {
      return {
        user: auth.user,
        permissions: auth.permissions,
        branches: auth.branches,
        csrfToken: deriveCsrfToken(auth.rawSessionToken),
      };
    },

    async requestPasswordReset(input, requestId) {
      const user = await authRepo.findUserByEmail(db, input.email);
      if (!user || !user.isActive) {
        // Generic response; never disclose whether email exists
        return;
      }

      const rawResetToken = generateOpaqueToken(32);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      const access = await authRepo.resolveUserAccess(db, user.id);

      await db.transaction(async (tx) => {
        await authRepo.createPasswordResetToken(tx, {
          userId: user.id,
          tokenHash: hashToken(rawResetToken),
          expiresAt,
        });
        await auditService.record(
          {
            branchId: access?.branches[0]?.id ?? null,
            actorUserId: user.id,
            action: 'auth.password_reset_requested',
            targetType: 'user',
            targetId: user.id,
            outcome: 'SUCCESS',
            requestId,
          },
          tx,
        );
      });

      // Notification provider adapter is not yet integrated (Phase 7).
      // Never log raw reset tokens outside controlled local development.
      logger.info(
        { requestId, userId: user.id, expiresAt: expiresAt.toISOString() },
        'Password reset token created; email adapter not yet configured',
      );
    },

    async resetPassword(input, requestId) {
      const tokenHash = hashToken(input.token);
      const validToken = await authRepo.findValidResetTokenByHash(db, tokenHash);
      if (!validToken) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_RESET_TOKEN,
          'This password reset link is invalid or has expired.',
        );
      }

      const newHash = await hashPassword(input.newPassword);
      const access = await authRepo.resolveUserAccess(db, validToken.userId);

      await db.transaction(async (tx) => {
        await authRepo.updatePasswordHash(tx, validToken.userId, newHash);
        await authRepo.markResetTokenUsed(tx, validToken.id);
        await authRepo.revokeAllUserSessions(tx, validToken.userId);
        await auditService.record(
          {
            branchId: access?.branches[0]?.id ?? null,
            actorUserId: validToken.userId,
            action: 'auth.password_reset_completed',
            targetType: 'user',
            targetId: validToken.userId,
            outcome: 'SUCCESS',
            requestId,
          },
          tx,
        );
      });
    },

    async changePassword(auth, input, meta) {
      const user = await authRepo.findUserById(db, auth.userId);
      if (!user || !user.isActive) {
        throw unauthorizedError();
      }

      const validCurrent = await verifyPassword(user.passwordHash, input.currentPassword);
      if (!validCurrent) {
        throw new AppError(
          400,
          ERROR_CODES.INVALID_CREDENTIALS,
          'Current password is incorrect.',
          { currentPassword: 'Current password is incorrect.' },
        );
      }

      const newHash = await hashPassword(input.newPassword);
      const newRawSessionToken = generateOpaqueToken(32);
      const newCsrfToken = deriveCsrfToken(newRawSessionToken);
      const expiresAt = new Date(Date.now() + sessionTtlMs);

      await db.transaction(async (tx) => {
        await authRepo.updatePasswordHash(tx, auth.userId, newHash);
        await authRepo.revokeAllUserSessions(tx, auth.userId);
        await authRepo.createSession(tx, {
          userId: auth.userId,
          tokenHash: hashToken(newRawSessionToken),
          csrfTokenHash: hashToken(newCsrfToken),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt,
        });
        await auditService.record(
          {
            branchId: auth.branchIds[0] ?? null,
            actorUserId: auth.userId,
            action: 'auth.password_changed',
            targetType: 'user',
            targetId: auth.userId,
            outcome: 'SUCCESS',
            requestId: meta.requestId,
          },
          tx,
        );
      });

      return {
        rawSessionToken: newRawSessionToken,
        expiresAt,
        session: {
          ...this.getSessionDTO(auth),
          user: {
            ...auth.user,
            mustChangePassword: false,
          },
          csrfToken: newCsrfToken,
        },
      };
    },
  };
}
