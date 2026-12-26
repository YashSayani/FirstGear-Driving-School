import { and, eq, inArray, isNull } from 'drizzle-orm';
import { ERROR_CODES, ROLES, type RoleCode } from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import { guardianLinks, instructors, learners, lessons } from '../../db/schema/index.js';
import { forbiddenError } from '../../lib/errors.js';

export interface ScopeActor {
  userId: string;
  roles: RoleCode[];
  branchIds: string[];
}

export function isBranchStaffManager(roles: RoleCode[]): boolean {
  return roles.includes(ROLES.ADMIN) || roles.includes(ROLES.RECEPTIONIST);
}

/**
 * Central deny-by-default object-level learner scoping (SEC-02, SEC-03, SEC-06, PAR-04).
 * - ADMIN / RECEPTIONIST: returns `null` meaning all learners within `auth.branchIds`.
 * - LEARNER: only own row(s) linked via `learners.user_id`.
 * - INSTRUCTOR: only learners with at least one lesson assigned to this instructor.
 * - PARENT: only learners with an active, unrevoked `guardian_links` row (with optional
 *   consent flag filter: 'schedule' | 'progress' | 'payments').
 * - Unknown / unlinked actors: returns `[]` (deny by default).
 */
export async function resolveAccessibleLearnerIds(
  db: DbExecutor,
  auth: ScopeActor,
  options: { requireConsent?: 'schedule' | 'progress' | 'payments' } = {},
): Promise<string[] | null> {
  if (auth.branchIds.length === 0) return [];
  if (isBranchStaffManager(auth.roles)) return null;

  const allowed = new Set<string>();

  if (auth.roles.includes(ROLES.LEARNER)) {
    const ownRows = await db
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.userId, auth.userId), inArray(learners.branchId, auth.branchIds)));
    for (const r of ownRows) allowed.add(r.id);
  }

  if (auth.roles.includes(ROLES.INSTRUCTOR) && !options.requireConsent) {
    const [inst] = await db
      .select({ id: instructors.id })
      .from(instructors)
      .where(and(eq(instructors.userId, auth.userId), inArray(instructors.branchId, auth.branchIds)))
      .limit(1);
    if (inst) {
      const assigned = await db
        .select({ learnerId: lessons.learnerId })
        .from(lessons)
        .where(and(eq(lessons.instructorId, inst.id), inArray(lessons.branchId, auth.branchIds)));
      for (const r of assigned) {
        if (r.learnerId) allowed.add(r.learnerId);
      }
    }
  }

  if (auth.roles.includes(ROLES.PARENT)) {
    const conds = [
      eq(guardianLinks.guardianUserId, auth.userId),
      inArray(guardianLinks.branchId, auth.branchIds),
      isNull(guardianLinks.revokedAt),
    ];
    if (options.requireConsent === 'schedule') {
      conds.push(eq(guardianLinks.canViewSchedule, true));
    } else if (options.requireConsent === 'progress') {
      conds.push(eq(guardianLinks.canViewProgress, true));
    } else if (options.requireConsent === 'payments') {
      conds.push(eq(guardianLinks.canViewPayments, true));
    }
    const linked = await db
      .select({ learnerId: guardianLinks.learnerId })
      .from(guardianLinks)
      .where(and(...conds));
    for (const r of linked) allowed.add(r.learnerId);
  }

  return Array.from(allowed);
}

export async function assertLearnerAccessible(
  db: DbExecutor,
  auth: ScopeActor,
  learnerId: string,
  options: { requireConsent?: 'schedule' | 'progress' | 'payments' } = {},
): Promise<void> {
  const allowed = await resolveAccessibleLearnerIds(db, auth, options);
  if (allowed !== null && !allowed.includes(learnerId)) {
    throw forbiddenError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to access this learner record.',
    );
  }
}
