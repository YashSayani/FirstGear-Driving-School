import { describe, expect, it } from 'vitest';
import {
  createGuardianLinkSchema,
  createNotificationSchema,
  createTheoryQuestionSchema,
  generateCompPeriodSchema,
  updateCompPeriodSchema,
  upsertCompRuleSchema,
  upsertRtoCaseSchema,
} from '../src/index.js';

const UUID = '550e8400-e29b-41d4-a716-446655440000';

describe('Phase 7 validation schemas', () => {
  it('validates RTO cases with strict date formatting', () => {
    expect(
      upsertRtoCaseSchema.safeParse({
        learnerId: UUID,
        licenceStatus: 'ISSUED',
        issueDate: '2026-12-01',
        expiryDate: '2027-05-31',
      }).success,
    ).toBe(true);

    expect(
      upsertRtoCaseSchema.safeParse({
        learnerId: UUID,
        issueDate: '01-12-2026',
      }).success,
    ).toBe(false);
  });

  it('rejects out-of-bounds correctOptionIndex on theory questions', () => {
    expect(
      createTheoryQuestionSchema.safeParse({
        category: 'ROAD_SIGNS',
        prompt: 'What does an octagonal red sign mean?',
        options: ['Stop', 'Yield'],
        correctOptionIndex: 2,
      }).success,
    ).toBe(false);

    expect(
      createTheoryQuestionSchema.safeParse({
        category: 'ROAD_SIGNS',
        prompt: 'What does an octagonal red sign mean?',
        options: ['Stop', 'Yield'],
        correctOptionIndex: 0,
      }).success,
    ).toBe(true);
  });

  it('enforces dedupKey on notifications and consentNotes + conservative payment default on guardian links', () => {
    expect(
      createNotificationSchema.safeParse({
        recipientUserId: UUID,
        eventType: 'lesson.reminder',
        channel: 'IN_APP',
        title: 'Lesson tomorrow',
        message: 'Your car lesson is tomorrow at 7:00 AM.',
        dedupKey: 'lesson:123:reminder:24h',
      }).success,
    ).toBe(true);

    const guardian = createGuardianLinkSchema.safeParse({
      guardianEmail: 'parent@example.com',
      relationship: 'Mother',
      consentNotes: 'Signed paper consent collected at front desk',
    });
    expect(guardian.success).toBe(true);
    if (guardian.success) {
      expect(guardian.data.canViewPayments).toBe(false);
    }
  });

  it('requires reason for compensation adjustments and validates period ordering', () => {
    expect(
      upsertCompRuleSchema.safeParse({ model: 'PER_LESSON', ratePaise: 25000 }).success,
    ).toBe(true);
    expect(
      upsertCompRuleSchema.safeParse({ model: 'HOURLY', ratePaise: 250.5 }).success,
    ).toBe(false);

    expect(
      generateCompPeriodSchema.safeParse({
        instructorId: UUID,
        periodStart: '2026-12-31',
        periodEnd: '2026-12-01',
      }).success,
    ).toBe(false);

    expect(
      updateCompPeriodSchema.safeParse({ adjustmentPaise: 50000 }).success,
    ).toBe(false);
    expect(
      updateCompPeriodSchema.safeParse({
        adjustmentPaise: 50000,
        adjustmentReason: 'Approved weekend bonus',
      }).success,
    ).toBe(true);
  });
});
