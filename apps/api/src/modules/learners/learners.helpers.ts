import { randomInt } from 'node:crypto';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import {
  ERROR_CODES,
  type CourseDTO,
  type DocumentDTO,
  type EnrolmentDTO,
  type EnrolmentStatus,
  type EntitlementBalanceDTO,
  type EntitlementType,
  type LearnerDTO,
  type VehicleCategory,
} from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import {
  courseEntitlements,
  courses,
  documents,
  enrolments,
  entitlementLedger,
  learners,
  users,
} from '../../db/schema/index.js';
import { AppError, conflictError, notFoundError } from '../../lib/errors.js';

export function generateLearnerCode(): string {
  const year = new Date().getFullYear().toString().slice(-2);
  const rand = randomInt(100000, 999999);
  return `FG${year}-${rand}`;
}

export async function createEnrolmentWithLedgerSnapshot(
  tx: DbExecutor,
  input: {
    branchId: string;
    learnerId: string;
    courseId: string;
    sourceEnquiryId?: string | null;
    actorUserId: string;
  },
): Promise<{ enrolmentId: string; agreedPricePaise: number; courseName: string }> {
  const [courseRow] = await tx
    .select()
    .from(courses)
    .where(and(eq(courses.id, input.courseId), eq(courses.branchId, input.branchId)))
    .limit(1);

  if (!courseRow || !courseRow.isActive) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Selected course is unavailable.');
  }

  const entRows = await tx
    .select()
    .from(courseEntitlements)
    .where(eq(courseEntitlements.courseId, courseRow.id));

  if (entRows.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Selected course has no configured entitlements.');
  }

  // Lock learner row to prevent concurrent double-click duplicate active enrolments
  await tx
    .select({ id: learners.id })
    .from(learners)
    .where(eq(learners.id, input.learnerId))
    .for('update');

  const [existingActive] = await tx
    .select({ id: enrolments.id })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.learnerId, input.learnerId),
        eq(enrolments.courseId, courseRow.id),
        eq(enrolments.status, 'ACTIVE'),
      ),
    )
    .limit(1);

  if (existingActive) {
    throw conflictError(
      ERROR_CODES.DUPLICATE_RESOURCE,
      'This learner is already actively enrolled in the selected course.',
    );
  }

  // Immutable price & course snapshot (BR-06)
  const [enrolment] = await tx
    .insert(enrolments)
    .values({
      branchId: input.branchId,
      learnerId: input.learnerId,
      courseId: courseRow.id,
      sourceEnquiryId: input.sourceEnquiryId ?? null,
      courseCodeSnapshot: courseRow.code,
      courseNameSnapshot: courseRow.name,
      vehicleCategorySnapshot: courseRow.vehicleCategory,
      agreedPricePaise: courseRow.basePricePaise,
      lessonDurationMinutesSnapshot: courseRow.lessonDurationMinutes,
      status: 'ACTIVE',
      createdByUserId: input.actorUserId,
    })
    .returning({ id: enrolments.id });

  if (!enrolment) {
    throw new Error('Failed to create enrolment.');
  }

  // Initial entitlement credit entries — ledger-derived balances (BR-04)
  await tx.insert(entitlementLedger).values(
    entRows.map((e) => ({
      branchId: input.branchId,
      enrolmentId: enrolment.id,
      entitlementType: e.entitlementType,
      delta: e.quantity,
      reason: 'COURSE_PURCHASE',
      referenceType: 'enrolment',
      referenceId: enrolment.id,
      idempotencyKey: `enrolment:${enrolment.id}:grant:${e.entitlementType}`,
      actorUserId: input.actorUserId,
    })),
  );

  return {
    enrolmentId: enrolment.id,
    agreedPricePaise: courseRow.basePricePaise,
    courseName: courseRow.name,
  };
}

export async function loadEnrolmentsWithBalances(
  executor: DbExecutor,
  learnerId: string,
  branchIds: string[],
): Promise<EnrolmentDTO[]> {
  const rows = await executor
    .select()
    .from(enrolments)
    .where(and(eq(enrolments.learnerId, learnerId), inArray(enrolments.branchId, branchIds)))
    .orderBy(desc(enrolments.createdAt));

  if (rows.length === 0) return [];

  const enrolmentIds = rows.map((r) => r.id);
  const ledgerRows = await executor
    .select({
      enrolmentId: entitlementLedger.enrolmentId,
      entitlementType: entitlementLedger.entitlementType,
      delta: entitlementLedger.delta,
    })
    .from(entitlementLedger)
    .where(inArray(entitlementLedger.enrolmentId, enrolmentIds));

  const balanceMap = new Map<string, Map<EntitlementType, { purchased: number; consumed: number }>>();
  for (const entry of ledgerRows) {
    const byType = balanceMap.get(entry.enrolmentId) ?? new Map();
    const type = entry.entitlementType as EntitlementType;
    const current = byType.get(type) ?? { purchased: 0, consumed: 0 };
    if (entry.delta > 0) {
      current.purchased += entry.delta;
    } else {
      current.consumed += Math.abs(entry.delta);
    }
    byType.set(type, current);
    balanceMap.set(entry.enrolmentId, byType);
  }

  return rows.map((r) => {
    const byType = balanceMap.get(r.id) ?? new Map();
    const balances: EntitlementBalanceDTO[] = [];
    for (const [entitlementType, totals] of byType.entries()) {
      balances.push({
        entitlementType,
        purchased: totals.purchased,
        consumed: totals.consumed,
        remaining: totals.purchased - totals.consumed,
      });
    }
    return {
      id: r.id,
      branchId: r.branchId,
      learnerId: r.learnerId,
      courseId: r.courseId,
      sourceEnquiryId: r.sourceEnquiryId,
      courseCodeSnapshot: r.courseCodeSnapshot,
      courseNameSnapshot: r.courseNameSnapshot,
      vehicleCategorySnapshot: r.vehicleCategorySnapshot as VehicleCategory,
      agreedPricePaise: r.agreedPricePaise,
      lessonDurationMinutesSnapshot: r.lessonDurationMinutesSnapshot,
      status: r.status as EnrolmentStatus,
      enrolmentFormAcceptedAt: r.enrolmentFormAcceptedAt
        ? r.enrolmentFormAcceptedAt.toISOString()
        : null,
      balances,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function loadLearnerDocuments(
  executor: DbExecutor,
  learnerId: string,
  branchIds: string[],
): Promise<DocumentDTO[]> {
  const rows = await executor
    .select({
      id: documents.id,
      branchId: documents.branchId,
      learnerId: documents.learnerId,
      documentType: documents.documentType,
      originalFilename: documents.originalFilename,
      mimeType: documents.mimeType,
      sizeBytes: documents.sizeBytes,
      status: documents.status,
      reviewedByUserId: documents.reviewedByUserId,
      reviewedByName: users.fullName,
      reviewedAt: documents.reviewedAt,
      rejectionReason: documents.rejectionReason,
      createdAt: documents.createdAt,
    })
    .from(documents)
    .leftJoin(users, eq(documents.reviewedByUserId, users.id))
    .where(and(eq(documents.learnerId, learnerId), inArray(documents.branchId, branchIds)))
    .orderBy(desc(documents.createdAt));

  return rows.map((r) => ({
    id: r.id,
    branchId: r.branchId,
    learnerId: r.learnerId,
    documentType: r.documentType as DocumentDTO['documentType'],
    originalFilename: r.originalFilename,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    status: r.status as DocumentDTO['status'],
    reviewedByUserId: r.reviewedByUserId,
    reviewedByName: r.reviewedByName ?? null,
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    rejectionReason: r.rejectionReason,
    createdAt: r.createdAt.toISOString(),
  }));
}

export function mapLearnerRow(
  r: typeof learners.$inferSelect,
  activeEnrolmentCount?: number,
): LearnerDTO {
  return {
    id: r.id,
    branchId: r.branchId,
    learnerCode: r.learnerCode,
    fullName: r.fullName,
    phone: r.phone,
    email: r.email,
    dateOfBirth: r.dateOfBirth,
    address: r.address,
    emergencyContactName: r.emergencyContactName,
    emergencyContactPhone: r.emergencyContactPhone,
    pickupRequired: r.pickupRequired,
    pickupAddress: r.pickupAddress,
    pickupNotes: r.pickupNotes,
    isActive: r.isActive,
    ...(activeEnrolmentCount !== undefined ? { activeEnrolmentCount } : {}),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listLearnersScoped(
  executor: DbExecutor,
  branchIds: string[],
  query: { page: number; pageSize: number; search?: string; isActive?: boolean },
  allowedLearnerIds?: string[] | null,
) {
  if (branchIds.length === 0) return { rows: [], total: 0 };
  if (allowedLearnerIds !== undefined && allowedLearnerIds !== null && allowedLearnerIds.length === 0) {
    return { rows: [], total: 0 };
  }

  const conditions = [inArray(learners.branchId, branchIds)];
  if (allowedLearnerIds !== undefined && allowedLearnerIds !== null) {
    conditions.push(inArray(learners.id, allowedLearnerIds));
  }
  if (query.isActive !== undefined) {
    conditions.push(eq(learners.isActive, query.isActive));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    const cond = or(
      ilike(learners.fullName, pattern),
      ilike(learners.phone, pattern),
      ilike(learners.learnerCode, pattern),
    );
    if (cond) conditions.push(cond);
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [totalRow] = await executor.select({ total: count() }).from(learners).where(whereClause);
  const rows = await executor
    .select()
    .from(learners)
    .where(whereClause)
    .orderBy(desc(learners.createdAt))
    .limit(query.pageSize)
    .offset(offset);

  const learnerIds = rows.map((r) => r.id);
  const activeCountMap = new Map<string, number>();
  if (learnerIds.length > 0) {
    const counts = await executor
      .select({ learnerId: enrolments.learnerId, total: count() })
      .from(enrolments)
      .where(and(inArray(enrolments.learnerId, learnerIds), eq(enrolments.status, 'ACTIVE')))
      .groupBy(enrolments.learnerId);
    for (const c of counts) {
      activeCountMap.set(c.learnerId, Number(c.total));
    }
  }

  return {
    total: Number(totalRow?.total ?? 0),
    rows: rows.map((r) => mapLearnerRow(r, activeCountMap.get(r.id) ?? 0)),
  };
}

export async function assertLearnerInScope(
  executor: DbExecutor,
  learnerId: string,
  branchIds: string[],
) {
  const [row] = await executor
    .select()
    .from(learners)
    .where(and(eq(learners.id, learnerId), inArray(learners.branchId, branchIds)))
    .limit(1);
  if (!row) throw notFoundError('Learner not found.');
  return row;
}

export type { CourseDTO };
