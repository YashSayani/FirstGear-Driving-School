import { describe, expect, it } from 'vitest';
import {
  createCourseSchema,
  createEnrolmentSchema,
  reviewDocumentSchema,
} from '../src/index.js';

describe('Phase 2 validation schemas', () => {
  it('enforces integer non-negative paise and rejects duplicate entitlement types', () => {
    expect(
      createCourseSchema.safeParse({
        code: 'CAR-TEST',
        name: 'Car Test',
        vehicleCategory: 'CAR',
        basePricePaise: 750.5,
        lessonDurationMinutes: 45,
        entitlements: [{ entitlementType: 'PRACTICAL', quantity: 10 }],
      }).success,
    ).toBe(false);

    expect(
      createCourseSchema.safeParse({
        code: 'CAR-TEST',
        name: 'Car Test',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        entitlements: [
          { entitlementType: 'PRACTICAL', quantity: 10 },
          { entitlementType: 'PRACTICAL', quantity: 5 },
        ],
      }).success,
    ).toBe(false);

    expect(
      createCourseSchema.safeParse({
        code: 'CAR-TEST',
        name: 'Car Test',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
        entitlements: [
          { entitlementType: 'PRACTICAL', quantity: 20 },
          { entitlementType: 'SIMULATOR', quantity: 4 },
        ],
      }).success,
    ).toBe(true);
  });

  it('rejects client-supplied price or balance on enrolment creation', () => {
    expect(
      createEnrolmentSchema.safeParse({
        courseId: '550e8400-e29b-41d4-a716-446655440000',
        agreedPricePaise: 0,
      }).success,
    ).toBe(false);
  });

  it('requires rejectionReason when rejecting a document', () => {
    expect(reviewDocumentSchema.safeParse({ status: 'REJECTED' }).success).toBe(false);
    expect(
      reviewDocumentSchema.safeParse({ status: 'REJECTED', rejectionReason: 'Blurry photo' })
        .success,
    ).toBe(true);
    expect(reviewDocumentSchema.safeParse({ status: 'VERIFIED' }).success).toBe(true);
  });
});
