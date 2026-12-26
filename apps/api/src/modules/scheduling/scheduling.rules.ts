/**
 * Pure domain rules for FirstGear scheduling (BR-01, BR-02, BR-03).
 * No HTTP or DB dependencies so every boundary condition is unit-testable.
 */

export const DEFAULT_CANCELLATION_THRESHOLD_HOURS = 3;
export const DEFAULT_SCHOOL_OPEN_HHMM = '06:00';
export const DEFAULT_SCHOOL_CLOSE_HHMM = '20:00';
export const DEFAULT_SCHOOL_TIMEZONE = 'Asia/Kolkata';

export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  // Half-open [start, end): adjacent back-to-back lessons do NOT overlap.
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

/**
 * BR-03: Cancellation strictly less than thresholdHours before start consumes a session.
 * Cancellation at or more than thresholdHours before start does NOT consume a session.
 */
export function isLateCancellation(
  lessonStartsAt: Date,
  cancelledAt: Date,
  thresholdHours: number = DEFAULT_CANCELLATION_THRESHOLD_HOURS,
): boolean {
  const diffMs = lessonStartsAt.getTime() - cancelledAt.getTime();
  const thresholdMs = thresholdHours * 60 * 60 * 1000;
  return diffMs < thresholdMs;
}

function getLocalParts(
  date: Date,
  timeZone: string,
): { dateKey: string; dayOfWeek: number; minutesOfDay: number } {
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = Number(timeParts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(timeParts.find((p) => p.type === 'minute')?.value ?? '0');
  const safeHour = hour === 24 ? 0 : hour;

  const weekdayShort = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(date);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  return {
    dateKey,
    dayOfWeek: weekdayMap[weekdayShort] ?? 0,
    minutesOfDay: safeHour * 60 + minute,
  };
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Verifies lesson starts and ends on the same local school day inside [open, close].
 */
export function isWithinOperatingHours(
  startsAt: Date,
  endsAt: Date,
  openHHMM: string = DEFAULT_SCHOOL_OPEN_HHMM,
  closeHHMM: string = DEFAULT_SCHOOL_CLOSE_HHMM,
  timeZone: string = DEFAULT_SCHOOL_TIMEZONE,
): boolean {
  if (endsAt.getTime() <= startsAt.getTime()) return false;
  const start = getLocalParts(startsAt, timeZone);
  const end = getLocalParts(endsAt, timeZone);
  if (start.dateKey !== end.dateKey) return false;
  return (
    start.minutesOfDay >= hhmmToMinutes(openHHMM) &&
    end.minutesOfDay <= hhmmToMinutes(closeHHMM)
  );
}

/**
 * Checks whether a lesson falls within at least one active weekly availability rule.
 * If the instructor has no weekly rules configured yet, returns true so initial
 * scheduling isn't blocked until availability is populated.
 */
export function matchesAvailabilityRules(
  startsAt: Date,
  endsAt: Date,
  rules: Array<{ dayOfWeek: number; startTime: string; endTime: string; isActive: boolean }>,
  timeZone: string = DEFAULT_SCHOOL_TIMEZONE,
): boolean {
  const active = rules.filter((r) => r.isActive);
  if (active.length === 0) return true;
  const start = getLocalParts(startsAt, timeZone);
  const end = getLocalParts(endsAt, timeZone);
  if (start.dateKey !== end.dateKey) return false;

  return active.some(
    (r) =>
      r.dayOfWeek === start.dayOfWeek &&
      start.minutesOfDay >= hhmmToMinutes(r.startTime) &&
      end.minutesOfDay <= hhmmToMinutes(r.endTime),
  );
}

/**
 * Formats a Date as YYYY-MM-DD in the given IANA timezone.
 */
export function formatDateInTimeZone(
  date: Date,
  timeZone: string = DEFAULT_SCHOOL_TIMEZONE,
): string {
  return getLocalParts(date, timeZone).dateKey;
}

/**
 * Returns the matching holiday entry if startsAt falls on a configured holiday date in IST.
 */
export function findHolidayForDate<T extends { date: string; label: string }>(
  startsAt: Date,
  holidays: T[],
  timeZone: string = DEFAULT_SCHOOL_TIMEZONE,
): T | null {
  if (holidays.length === 0) return null;
  const dateKey = formatDateInTimeZone(startsAt, timeZone);
  return holidays.find((h) => h.date === dateKey) ?? null;
}

/**
 * Checks whether a candidate [newStart, newEnd) violates the configured travel buffer
 * against any existing lesson interval [startsAt, endsAt).
 * With bufferMinutes === 0, adjacent back-to-back lessons are allowed.
 */
export function violatesTravelBuffer(
  newStart: Date,
  newEnd: Date,
  existing: Array<{ startsAt: Date; endsAt: Date }>,
  bufferMinutes: number,
): boolean {
  if (bufferMinutes <= 0 || existing.length === 0) return false;
  const bufferMs = bufferMinutes * 60 * 1000;
  const bufferedStart = new Date(newStart.getTime() - bufferMs);
  const bufferedEnd = new Date(newEnd.getTime() + bufferMs);
  return existing.some((item) =>
    intervalsOverlap(bufferedStart, bufferedEnd, item.startsAt, item.endsAt),
  );
}
