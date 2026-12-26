import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import {
  ACTIVE_BLOCKING_LESSON_STATUSES,
  type FlaggedLessonConflictDTO,
  type HolidayEntry,
  type OperatingHoursConfig,
  type PolicyPlaceholderDTO,
} from '@firstgear/shared';
import type { DbExecutor } from '../../db/index.js';
import { learners, lessons, schoolSettings } from '../../db/schema/index.js';
import {
  DEFAULT_SCHOOL_CLOSE_HHMM,
  DEFAULT_SCHOOL_OPEN_HHMM,
  DEFAULT_SCHOOL_TIMEZONE,
  findHolidayForDate,
  isWithinOperatingHours,
} from '../scheduling/scheduling.rules.js';

export const SETTING_KEYS = {
  OPERATING_HOURS: 'operating_hours',
  PICKUP_TRAVEL_BUFFER_MINUTES: 'pickup_travel_buffer_minutes',
  HOLIDAYS: 'holidays',
} as const;

const EDITABLE_KEY_SET = new Set<string>(Object.values(SETTING_KEYS));

export interface BranchSchedulingConfig {
  operatingHours: OperatingHoursConfig;
  pickupTravelBufferMinutes: number;
  holidays: HolidayEntry[];
  pendingPolicies: PolicyPlaceholderDTO[];
  updatedAt: string | null;
}

export async function loadBranchSchedulingSettings(
  executor: DbExecutor,
  branchId: string,
): Promise<BranchSchedulingConfig> {
  const rows = await executor
    .select()
    .from(schoolSettings)
    .where(eq(schoolSettings.branchId, branchId));

  let operatingHours: OperatingHoursConfig = {
    start: DEFAULT_SCHOOL_OPEN_HHMM,
    end: DEFAULT_SCHOOL_CLOSE_HHMM,
    timezone: DEFAULT_SCHOOL_TIMEZONE,
  };
  let pickupTravelBufferMinutes = 0;
  let holidays: HolidayEntry[] = [];
  let latestUpdatedAt: Date | null = null;
  const pendingPolicies: PolicyPlaceholderDTO[] = [];

  for (const row of rows) {
    if (!latestUpdatedAt || row.updatedAt.getTime() > latestUpdatedAt.getTime()) {
      latestUpdatedAt = row.updatedAt;
    }

    if (row.key === SETTING_KEYS.OPERATING_HOURS) {
      const v = row.value;
      if (typeof v.start === 'string' && typeof v.end === 'string') {
        operatingHours = {
          start: v.start,
          end: v.end,
          timezone:
            typeof v.timezone === 'string' && v.timezone.trim()
              ? v.timezone
              : DEFAULT_SCHOOL_TIMEZONE,
        };
      }
      continue;
    }

    if (row.key === SETTING_KEYS.PICKUP_TRAVEL_BUFFER_MINUTES) {
      const mins = Number(row.value.minutes);
      if (Number.isInteger(mins) && mins >= 0 && mins <= 180) {
        pickupTravelBufferMinutes = mins;
      }
      continue;
    }

    if (row.key === SETTING_KEYS.HOLIDAYS) {
      const raw = row.value.dates;
      if (Array.isArray(raw)) {
        holidays = raw
          .filter(
            (item): item is { date: string; label: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as Record<string, unknown>).date === 'string' &&
              typeof (item as Record<string, unknown>).label === 'string',
          )
          .sort((a, b) => a.date.localeCompare(b.date));
      }
      continue;
    }

    if (!EDITABLE_KEY_SET.has(row.key)) {
      pendingPolicies.push({
        key: row.key,
        status: row.status,
        value: row.value,
        updatedAt: row.updatedAt.toISOString(),
      });
    }
  }

  pendingPolicies.sort((a, b) => a.key.localeCompare(b.key));

  return {
    operatingHours,
    pickupTravelBufferMinutes,
    holidays,
    pendingPolicies,
    updatedAt: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
  };
}

export async function findConflictingFutureLessons(
  executor: DbExecutor,
  branchId: string,
  config: Pick<BranchSchedulingConfig, 'operatingHours' | 'holidays'>,
  now: Date = new Date(),
): Promise<FlaggedLessonConflictDTO[]> {
  const futureLessons = await executor
    .select({
      id: lessons.id,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      learnerName: learners.fullName,
    })
    .from(lessons)
    .innerJoin(learners, eq(lessons.learnerId, learners.id))
    .where(
      and(
        eq(lessons.branchId, branchId),
        gte(lessons.startsAt, now),
        inArray(lessons.status, [...ACTIVE_BLOCKING_LESSON_STATUSES]),
      ),
    )
    .orderBy(asc(lessons.startsAt));

  const conflicts: FlaggedLessonConflictDTO[] = [];
  for (const l of futureLessons) {
    const holiday = findHolidayForDate(l.startsAt, config.holidays, config.operatingHours.timezone);
    if (holiday) {
      conflicts.push({
        lessonId: l.id,
        startsAt: l.startsAt.toISOString(),
        endsAt: l.endsAt.toISOString(),
        learnerName: l.learnerName,
        reason: `Falls on holiday: ${holiday.label} (${holiday.date})`,
      });
      continue;
    }
    if (
      !isWithinOperatingHours(
        l.startsAt,
        l.endsAt,
        config.operatingHours.start,
        config.operatingHours.end,
        config.operatingHours.timezone,
      )
    ) {
      conflicts.push({
        lessonId: l.id,
        startsAt: l.startsAt.toISOString(),
        endsAt: l.endsAt.toISOString(),
        learnerName: l.learnerName,
        reason: `Outside operating hours (${config.operatingHours.start}–${config.operatingHours.end} ${config.operatingHours.timezone})`,
      });
    }
  }
  return conflicts;
}
