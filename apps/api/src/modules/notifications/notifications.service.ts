import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import {
  ACTIVE_BLOCKING_LESSON_STATUSES,
  type ReminderDispatchResultDTO,
} from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import {
  guardianLinks,
  instructors,
  learners,
  lessons,
  notifications,
} from '../../db/schema/index.js';
import { DEFAULT_SCHOOL_TIMEZONE } from '../scheduling/scheduling.rules.js';

function formatIstDateTimeShort(date: Date, timeZone: string = DEFAULT_SCHOOL_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function getTomorrowIstBounds(now: Date = new Date()): {
  targetDateIst: string;
  startUtc: Date;
  endUtc: Date;
} {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const targetDateIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEFAULT_SCHOOL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(tomorrow);
  return {
    targetDateIst,
    startUtc: new Date(`${targetDateIst}T00:00:00+05:30`),
    endUtc: new Date(`${targetDateIst}T23:59:59.999+05:30`),
  };
}

async function resolveScheduleRecipients(
  executor: DbExecutor,
  input: {
    learnerId: string | null;
    instructorIds: string[];
    includeInstructors: boolean;
  },
): Promise<string[]> {
  const recipients = new Set<string>();

  if (input.learnerId) {
    const [learner] = await executor
      .select({ userId: learners.userId })
      .from(learners)
      .where(eq(learners.id, input.learnerId))
      .limit(1);
    if (learner?.userId) recipients.add(learner.userId);

    const guardianRows = await executor
      .select({ guardianUserId: guardianLinks.guardianUserId })
      .from(guardianLinks)
      .where(
        and(
          eq(guardianLinks.learnerId, input.learnerId),
          eq(guardianLinks.canViewSchedule, true),
          isNull(guardianLinks.revokedAt),
        ),
      );
    for (const g of guardianRows) {
      recipients.add(g.guardianUserId);
    }
  }

  if (input.includeInstructors && input.instructorIds.length > 0) {
    const uniqueInstIds = Array.from(new Set(input.instructorIds));
    const instRows = await executor
      .select({ userId: instructors.userId })
      .from(instructors)
      .where(inArray(instructors.id, uniqueInstIds));
    for (const i of instRows) {
      if (i.userId) recipients.add(i.userId);
    }
  }

  return Array.from(recipients);
}

async function insertDeduplicatedInAppNotifications(
  executor: DbExecutor,
  input: {
    branchId: string;
    recipientUserIds: string[];
    eventType: string;
    title: string;
    message: string;
    dedupPrefix: string;
  },
): Promise<{ createdCount: number; skippedDuplicatesCount: number }> {
  if (input.recipientUserIds.length === 0) {
    return { createdCount: 0, skippedDuplicatesCount: 0 };
  }

  const now = new Date();
  let createdCount = 0;
  let skippedDuplicatesCount = 0;

  for (const userId of input.recipientUserIds) {
    const dedupKey = `${input.dedupPrefix}:${userId}`.slice(0, 140);
    const inserted = await executor
      .insert(notifications)
      .values({
        branchId: input.branchId,
        recipientUserId: userId,
        eventType: input.eventType,
        channel: 'IN_APP',
        title: input.title.slice(0, 160),
        message: input.message,
        dedupKey,
        deliveryStatus: 'SENT',
        attempts: 1,
        maxAttempts: 3,
        lastError: null,
        sentAt: now,
      })
      .onConflictDoNothing({ target: notifications.dedupKey })
      .returning({ id: notifications.id });

    if (inserted.length > 0) {
      createdCount += 1;
    } else {
      skippedDuplicatesCount += 1;
    }
  }

  return { createdCount, skippedDuplicatesCount };
}

/**
 * Atomic, deduplicated in-app notifications for booking, rescheduling, and cancellation (NOT-01).
 */
export async function emitLessonLifecycleNotifications(
  tx: DbExecutor,
  input: {
    action: 'BOOKED' | 'RESCHEDULED' | 'CANCELLED';
    branchId: string;
    lessonId: string;
    eventId?: string;
    learnerId: string | null;
    instructorIds: string[];
    startsAt: Date;
    reason?: string | null;
  },
): Promise<void> {
  const slotText = formatIstDateTimeShort(input.startsAt);
  const recipientUserIds = await resolveScheduleRecipients(tx, {
    learnerId: input.learnerId,
    instructorIds: input.instructorIds,
    includeInstructors: true,
  });

  if (input.action === 'BOOKED') {
    await insertDeduplicatedInAppNotifications(tx, {
      branchId: input.branchId,
      recipientUserIds,
      eventType: 'LESSON_BOOKED',
      title: 'Lesson booked',
      message: `A driving lesson has been scheduled for ${slotText} IST.`,
      dedupPrefix: `lesson:${input.lessonId}:booked`,
    });
    return;
  }

  if (input.action === 'RESCHEDULED') {
    const suffix = input.eventId ? `:${input.eventId}` : '';
    const reasonSuffix = input.reason ? ` Reason: ${input.reason}` : '';
    await insertDeduplicatedInAppNotifications(tx, {
      branchId: input.branchId,
      recipientUserIds,
      eventType: 'LESSON_RESCHEDULED',
      title: 'Lesson rescheduled',
      message: `A driving lesson has been moved to ${slotText} IST.${reasonSuffix}`,
      dedupPrefix: `lesson:${input.lessonId}:rescheduled${suffix}`,
    });
    return;
  }

  const reasonSuffix = input.reason ? ` Reason: ${input.reason}` : '';
  await insertDeduplicatedInAppNotifications(tx, {
    branchId: input.branchId,
    recipientUserIds,
    eventType: 'LESSON_CANCELLED',
    title: 'Lesson cancelled',
    message: `The driving lesson scheduled for ${slotText} IST has been cancelled.${reasonSuffix}`,
    dedupPrefix: `lesson:${input.lessonId}:cancelled`,
  });
}

/**
 * Deduplicated next-day reminder dispatcher targeting active lessons in tomorrow's IST window ONLY (NOT-02).
 */
export async function dispatchNextDayLessonReminders(
  db: DbExecutor,
  options: { branchIds: string[]; now?: Date },
): Promise<ReminderDispatchResultDTO> {
  const { targetDateIst, startUtc, endUtc } = getTomorrowIstBounds(options.now);
  if (options.branchIds.length === 0) {
    return {
      targetDateIst,
      activeLessonsScanned: 0,
      createdCount: 0,
      skippedDuplicatesCount: 0,
    };
  }

  const activeLessons = await db
    .select({
      id: lessons.id,
      branchId: lessons.branchId,
      learnerId: lessons.learnerId,
      instructorId: lessons.instructorId,
      startsAt: lessons.startsAt,
    })
    .from(lessons)
    .where(
      and(
        inArray(lessons.branchId, options.branchIds),
        inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
        gte(lessons.startsAt, startUtc),
        lte(lessons.startsAt, endUtc),
      ),
    );

  let createdCount = 0;
  let skippedDuplicatesCount = 0;

  for (const lesson of activeLessons) {
    const recipientUserIds = await resolveScheduleRecipients(db, {
      learnerId: lesson.learnerId,
      instructorIds: [lesson.instructorId],
      includeInstructors: false,
    });
    const slotText = formatIstDateTimeShort(lesson.startsAt);
    const result = await insertDeduplicatedInAppNotifications(db, {
      branchId: lesson.branchId,
      recipientUserIds,
      eventType: 'LESSON_REMINDER_NEXT_DAY',
      title: 'Upcoming lesson tomorrow',
      message: `Reminder: your driving lesson is scheduled for ${slotText} IST.`,
      dedupPrefix: `lesson:${lesson.id}:reminder:${targetDateIst}`,
    });
    createdCount += result.createdCount;
    skippedDuplicatesCount += result.skippedDuplicatesCount;
  }

  return {
    targetDateIst,
    activeLessonsScanned: activeLessons.length,
    createdCount,
    skippedDuplicatesCount,
  };
}
