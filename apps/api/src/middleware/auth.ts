import type { RequestHandler } from 'express';
import { ERROR_CODES, type PermissionCode } from '@firstgear/shared';
import type { AuthService } from '../modules/auth/auth.service.js';
import { forbiddenError, unauthorizedError } from '../lib/errors.js';
import { hashToken, safeEqualHex } from '../lib/security.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const PASSWORD_CHANGE_EXEMPT_PATHS = new Set([
  '/api/v1/auth/me',
  '/api/v1/auth/change-password',
  '/api/v1/auth/logout',
]);

export function createAuthMiddleware(cookieName: string, authService: AuthService) {
  const requireAuth: RequestHandler = async (req, _res, next) => {
    try {
      const rawToken = req.cookies?.[cookieName];
      if (typeof rawToken !== 'string' || rawToken.length < 20) {
        throw unauthorizedError(ERROR_CODES.UNAUTHENTICATED, 'Please sign in to continue.');
      }

      const authContext = await authService.resolveSession(rawToken);
      if (!authContext) {
        throw unauthorizedError(ERROR_CODES.UNAUTHENTICATED, 'Your session has expired. Please sign in again.');
      }

      // Server-enforced forced password change for temporary passwords
      const pathname = (req.originalUrl.split('?', 1)[0] ?? '').replace(/\/+$/, '');
      if (authContext.user.mustChangePassword && !PASSWORD_CHANGE_EXEMPT_PATHS.has(pathname)) {
        throw forbiddenError(
          ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
          'You must change your temporary password before continuing.',
        );
      }

      req.auth = authContext;
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireCsrf: RequestHandler = (req, _res, next) => {
    if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    if (!req.auth) {
      next(unauthorizedError());
      return;
    }

    const headerToken = req.header('x-csrf-token');
    if (typeof headerToken !== 'string' || headerToken.length < 20) {
      next(forbiddenError(ERROR_CODES.CSRF_INVALID, 'Invalid or missing CSRF token.'));
      return;
    }

    const suppliedHash = hashToken(headerToken);
    if (!safeEqualHex(suppliedHash, req.auth.csrfTokenHash)) {
      next(forbiddenError(ERROR_CODES.CSRF_INVALID, 'Invalid or missing CSRF token.'));
      return;
    }

    next();
  };

  const requirePermission = (permission: PermissionCode): RequestHandler => {
    return (req, _res, next) => {
      if (!req.auth) {
        next(unauthorizedError());
        return;
      }

      if (!req.auth.permissions.includes(permission)) {
        next(
          forbiddenError(
            ERROR_CODES.FORBIDDEN,
            'You do not have permission to perform this action.',
          ),
        );
        return;
      }

      next();
    };
  };

  return { requireAuth, requireCsrf, requirePermission };
}

export function assertBranchScope(actorBranchIds: string[], targetBranchId: string): void {
  if (!actorBranchIds.includes(targetBranchId)) {
    throw forbiddenError(
      ERROR_CODES.FORBIDDEN,
      'You do not have access to this branch.',
    );
  }
}
