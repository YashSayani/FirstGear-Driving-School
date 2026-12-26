import { describe, expect, it } from 'vitest';
import {
  createFuelRecordSchema,
  createMaintenanceRecordSchema,
  createTrafficFineSchema,
} from '../src/index.js';

describe('Phase 5 fleet validation schemas', () => {
  it('enforces BR-10 evidence requirement when attributing a traffic fine', () => {
    // Default unassigned under review is valid without instructor/evidence
    expect(
      createTrafficFineSchema.safeParse({
        fineDate: '2026-12-26',
        amountPaise: 50000,
      }).success,
    ).toBe(true);

    // Attributing without evidence MUST fail
    expect(
      createTrafficFineSchema.safeParse({
        fineDate: '2026-12-26',
        amountPaise: 50000,
        attributionStatus: 'ATTRIBUTED',
        attributedInstructorId: '550e8400-e29b-41d4-a716-446655440000',
      }).success,
    ).toBe(false);

    // Attributing WITH instructor and evidence passes
    expect(
      createTrafficFineSchema.safeParse({
        fineDate: '2026-12-26',
        amountPaise: 50000,
        attributionStatus: 'ATTRIBUTED',
        attributedInstructorId: '550e8400-e29b-41d4-a716-446655440000',
        evidenceNotes: 'Verified against active lesson LS-104 GPS/challan timestamp photo',
      }).success,
    ).toBe(true);
  });

  it('rejects floating-point or negative money/fuel quantities', () => {
    expect(
      createMaintenanceRecordSchema.safeParse({
        maintenanceType: 'SERVICE',
        serviceDate: '2026-12-26',
        description: 'Oil change',
        costPaise: 1500.5,
      }).success,
    ).toBe(false);

    expect(
      createFuelRecordSchema.safeParse({
        fueledDate: '2026-12-26',
        litersMl: -1000,
        costPaise: 100000,
      }).success,
    ).toBe(false);
  });
});
