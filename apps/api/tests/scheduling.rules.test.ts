import { describe, expect, it } from 'vitest';
import {
  findHolidayForDate,
  intervalsOverlap,
  isLateCancellation,
  isWithinOperatingHours,
  matchesAvailabilityRules,
  violatesTravelBuffer,
} from '../src/modules/scheduling/scheduling.rules.js';

describe('scheduling domain rules (BR-01, BR-02, BR-03)', () => {
  it('applies exact 3-hour cancellation boundary', () => {
    const start = new Date('2026-12-27T10:00:00+05:30');
    // 2h 59m before -> late (consumes session)
    expect(isLateCancellation(start, new Date('2026-12-27T07:01:00+05:30'), 3)).toBe(true);
    // 2h before -> late
    expect(isLateCancellation(start, new Date('2026-12-27T08:00:00+05:30'), 3)).toBe(true);
    // Exactly 3h before -> NOT late (does not consume)
    expect(isLateCancellation(start, new Date('2026-12-27T07:00:00+05:30'), 3)).toBe(false);
    // 4h before -> NOT late
    expect(isLateCancellation(start, new Date('2026-12-27T06:00:00+05:30'), 3)).toBe(false);
  });

  it('uses half-open intervals so adjacent back-to-back lessons do not overlap', () => {
    const aStart = new Date('2026-12-27T10:00:00+05:30');
    const aEnd = new Date('2026-12-27T10:45:00+05:30');
    const bStart = new Date('2026-12-27T10:45:00+05:30');
    const bEnd = new Date('2026-12-27T11:30:00+05:30');
    expect(intervalsOverlap(aStart, aEnd, bStart, bEnd)).toBe(false);

    const overlapStart = new Date('2026-12-27T10:30:00+05:30');
    const overlapEnd = new Date('2026-12-27T11:15:00+05:30');
    expect(intervalsOverlap(aStart, aEnd, overlapStart, overlapEnd)).toBe(true);
  });

  it('enforces 6:00 AM - 8:00 PM IST school operating hours', () => {
    expect(
      isWithinOperatingHours(
        new Date('2026-12-27T06:00:00+05:30'),
        new Date('2026-12-27T06:45:00+05:30'),
      ),
    ).toBe(true);
    expect(
      isWithinOperatingHours(
        new Date('2026-12-27T19:15:00+05:30'),
        new Date('2026-12-27T20:00:00+05:30'),
      ),
    ).toBe(true);
    expect(
      isWithinOperatingHours(
        new Date('2026-12-27T05:30:00+05:30'),
        new Date('2026-12-27T06:15:00+05:30'),
      ),
    ).toBe(false);
    expect(
      isWithinOperatingHours(
        new Date('2026-12-27T19:30:00+05:30'),
        new Date('2026-12-27T20:15:00+05:30'),
      ),
    ).toBe(false);
  });

  it('checks weekly availability rules in IST', () => {
    // 2026-12-28 is Monday (dayOfWeek = 1)
    const rules = [{ dayOfWeek: 1, startTime: '06:00', endTime: '12:00', isActive: true }];
    expect(
      matchesAvailabilityRules(
        new Date('2026-12-28T09:00:00+05:30'),
        new Date('2026-12-28T09:45:00+05:30'),
        rules,
      ),
    ).toBe(true);
    expect(
      matchesAvailabilityRules(
        new Date('2026-12-28T15:00:00+05:30'),
        new Date('2026-12-28T15:45:00+05:30'),
        rules,
      ),
    ).toBe(false);
    // No rules configured -> allowed
    expect(
      matchesAvailabilityRules(
        new Date('2026-12-28T15:00:00+05:30'),
        new Date('2026-12-28T15:45:00+05:30'),
        [],
      ),
    ).toBe(true);
  });

  it('detects configured holiday dates in IST', () => {
    const holidays = [{ date: '2026-01-26', label: 'Republic Day' }];
    expect(findHolidayForDate(new Date('2026-01-26T09:00:00+05:30'), holidays)).toEqual(
      holidays[0],
    );
    expect(findHolidayForDate(new Date('2026-01-27T09:00:00+05:30'), holidays)).toBeNull();
  });

  it('enforces pickup travel buffer only when bufferMinutes > 0', () => {
    const existing = [
      {
        startsAt: new Date('2026-12-28T09:00:00+05:30'),
        endsAt: new Date('2026-12-28T09:45:00+05:30'),
      },
    ];
    const adjStart = new Date('2026-12-28T09:45:00+05:30');
    const adjEnd = new Date('2026-12-28T10:30:00+05:30');
    expect(violatesTravelBuffer(adjStart, adjEnd, existing, 0)).toBe(false);
    expect(violatesTravelBuffer(adjStart, adjEnd, existing, 15)).toBe(true);
    expect(
      violatesTravelBuffer(
        new Date('2026-12-28T10:00:00+05:30'),
        new Date('2026-12-28T10:45:00+05:30'),
        existing,
        15,
      ),
    ).toBe(false);
  });
});
