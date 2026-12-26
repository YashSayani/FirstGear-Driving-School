import { describe, expect, it } from 'vitest';
import { recordLessonSchema } from '../src/index.js';

describe('Phase 4 lesson record & skill assessment schemas', () => {
  it('validates attendance, outcome, and unique 1-5 skill ratings', () => {
    const ok = recordLessonSchema.safeParse({
      attendanceStatus: 'PRESENT',
      outcome: 'COMPLETED',
      topicsPractised: 'Clutch control and reversing',
      nextSteps: 'Hill start practice',
      skills: [
        { skillCode: 'CLUTCH_CONTROL', rating: 4 },
        { skillCode: 'REVERSING', rating: 3 },
      ],
    });
    expect(ok.success).toBe(true);

    // Out-of-range rating rejected
    expect(
      recordLessonSchema.safeParse({
        attendanceStatus: 'PRESENT',
        outcome: 'COMPLETED',
        skills: [{ skillCode: 'STEERING', rating: 6 }],
      }).success,
    ).toBe(false);

    // Duplicate skill code rejected
    expect(
      recordLessonSchema.safeParse({
        attendanceStatus: 'PRESENT',
        outcome: 'COMPLETED',
        skills: [
          { skillCode: 'BRAKING', rating: 4 },
          { skillCode: 'BRAKING', rating: 5 },
        ],
      }).success,
    ).toBe(false);

    // Mass-assignment unknown field rejected
    expect(
      recordLessonSchema.safeParse({
        attendanceStatus: 'PRESENT',
        outcome: 'COMPLETED',
        sessionConsumed: false,
      }).success,
    ).toBe(false);
  });
});
