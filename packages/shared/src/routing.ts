import { PERMISSIONS, ROLES, type PermissionCode, type RoleCode } from './rbac.js';

export const ROLE_HOME_PATHS: Record<RoleCode, string> = {
  [ROLES.ADMIN]: '/admin',
  [ROLES.RECEPTIONIST]: '/desk',
  [ROLES.INSTRUCTOR]: '/instructor',
  [ROLES.LEARNER]: '/home',
  [ROLES.PARENT]: '/parent',
};

const AUTH_LOOP_PATHS = new Set([
  '/',
  '/login',
  '/forgot-password',
  '/reset-password',
  '/change-password',
  '/choose-workspace',
]);

/**
 * Resolves a role from the server-verified `serverRoles` array only.
 * Never trusts client-supplied roles that are absent from the session.
 */
export function resolveActiveRole(
  serverRoles: readonly RoleCode[],
  savedRole?: string | null,
): RoleCode | null {
  if (serverRoles.length === 0) return null;
  if (serverRoles.length === 1) return serverRoles[0]!;
  if (savedRole && serverRoles.includes(savedRole as RoleCode)) {
    return savedRole as RoleCode;
  }
  return null;
}

export function getRoleHomePath(role: RoleCode | null): string {
  if (!role) return '/login';
  return ROLE_HOME_PATHS[role] ?? '/login';
}

/**
 * Strictly validates that a redirect target is a same-origin relative path inside this app.
 * Blocks protocol-relative URLs (//evil.com), schemes (https:, javascript:), backslashes,
 * control characters, and auth loop routes.
 */
export function isSafeInternalPath(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//')) return false;
  if (trimmed.includes('\\')) return false;
  // Reject ASCII control characters
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  // Reject scheme embedded before first slash/query (e.g. /foo or encoded)
  const pathname = (trimmed.split(/[?#]/, 1)[0] ?? '').replace(/\/+$/, '') || '/';
  if (AUTH_LOOP_PATHS.has(pathname)) return false;
  // Must parse cleanly against a fixed dummy origin with identical origin
  try {
    const parsed = new URL(trimmed, 'http://firstgear.internal');
    if (parsed.origin !== 'http://firstgear.internal') return false;
  } catch {
    return false;
  }
  return true;
}

/**
 * Checks whether the signed-in server session is allowed to open an internal pathname.
 */
export function canAccessPath(
  rawPath: string,
  serverRoles: readonly RoleCode[],
  serverPermissions: readonly PermissionCode[],
): boolean {
  const pathname = (rawPath.split(/[?#]/, 1)[0] ?? '').replace(/\/+$/, '') || '/';

  // Role home routes require holding that exact server role
  if (pathname === '/admin') return serverRoles.includes(ROLES.ADMIN);
  if (pathname === '/desk') return serverRoles.includes(ROLES.RECEPTIONIST);
  if (pathname === '/instructor') return serverRoles.includes(ROLES.INSTRUCTOR);
  if (pathname === '/home') return serverRoles.includes(ROLES.LEARNER);
  if (pathname === '/parent') return serverRoles.includes(ROLES.PARENT);

  // Universal authenticated routes
  if (pathname === '/notifications') return true;

  // Permission-gated routes
  const has = (p: PermissionCode) => serverPermissions.includes(p);
  if (pathname === '/enquiries') return has(PERMISSIONS.ENQUIRY_READ);
  if (pathname === '/learners' || pathname.startsWith('/learners/')) return has(PERMISSIONS.LEARNER_READ);
  if (pathname === '/schedule') return has(PERMISSIONS.LESSON_READ);
  if (pathname === '/vehicles' || pathname.startsWith('/vehicles/')) return has(PERMISSIONS.VEHICLE_READ);
  if (pathname === '/payments') return has(PERMISSIONS.PAYMENT_READ);
  if (pathname === '/rto') return has(PERMISSIONS.LEARNER_READ);
  if (pathname === '/theory') {
    return (
      has(PERMISSIONS.COURSE_READ) &&
      serverRoles.some(
        (r) => r === ROLES.ADMIN || r === ROLES.INSTRUCTOR || r === ROLES.LEARNER,
      )
    );
  }
  if (pathname === '/compensation') return has(PERMISSIONS.COMPENSATION_READ);
  if (pathname === '/reports') return has(PERMISSIONS.REPORT_VIEW);
  if (pathname === '/courses') return has(PERMISSIONS.COURSE_READ);
  if (pathname === '/instructors') return has(PERMISSIONS.INSTRUCTOR_READ);
  if (pathname === '/staff') return has(PERMISSIONS.USER_READ);
  if (pathname === '/settings') return has(PERMISSIONS.SETTINGS_READ);
  if (pathname === '/audit-logs') return has(PERMISSIONS.AUDIT_READ);

  // Unknown paths fall back to role home
  return false;
}

/**
 * Computes the safe post-login destination from server-verified roles/permissions only.
 */
export function resolveSafeRedirect(
  rawNext: unknown,
  serverRoles: readonly RoleCode[],
  serverPermissions: readonly PermissionCode[],
  activeRole: RoleCode | null,
): string {
  const fallback = getRoleHomePath(activeRole ?? serverRoles[0] ?? null);
  if (!isSafeInternalPath(rawNext)) return fallback;
  const trimmed = rawNext.trim();
  if (!canAccessPath(trimmed, serverRoles, serverPermissions)) return fallback;
  return trimmed;
}
