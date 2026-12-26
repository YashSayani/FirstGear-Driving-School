import { z } from 'zod';
import { ENTITLEMENT_TYPES, VEHICLE_CATEGORIES, type EntitlementType, type VehicleCategory } from './phase2.js';
import { paginationQuerySchema, uuidSchema } from './schemas.js';

export const VEHICLE_STATUSES = [
  'AVAILABLE',
  'ASSIGNED',
  'MAINTENANCE',
  'BREAKDOWN',
  'INACTIVE',
] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const UNAVAILABLE_VEHICLE_STATUSES: readonly VehicleStatus[] = [
  'MAINTENANCE',
  'BREAKDOWN',
  'INACTIVE',
];

export const LESSON_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'DISRUPTED',
] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const ACTIVE_BLOCKING_LESSON_STATUSES: readonly LessonStatus[] = [
  'SCHEDULED',
  'CONFIRMED',
  'IN_PROGRESS',
];

export interface VehicleDTO {
  id: string;
  branchId: string;
  registrationNumber: string;
  vehicleCategory: VehicleCategory;
  makeModel: string;
  status: VehicleStatus;
  isGearless?: boolean;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilityRuleDTO {
  id: string;
  instructorId: string;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  isActive: boolean;
}

export interface InstructorLeaveDTO {
  id: string;
  branchId: string;
  instructorId: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
  status: string;
  createdAt: string;
}

export interface LessonDTO {
  id: string;
  branchId: string;
  enrolmentId: string | null;
  learnerId: string | null;
  enquiryId?: string | null;
  isTrial?: boolean;
  preferredInstructorNote?: string | null;
  learnerName: string;
  learnerCode: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleCategory: VehicleCategory;
  entitlementType: EntitlementType;
  startsAt: string;
  endsAt: string;
  status: LessonStatus;
  pickupAddress: string | null;
  notes: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  sessionConsumed: boolean;
  createdAt: string;
  updatedAt: string;
}

export const createVehicleSchema = z
  .object({
    registrationNumber: z
      .string()
      .trim()
      .toUpperCase()
      .min(4, 'Enter the registration number.')
      .max(24),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES),
    makeModel: z.string().trim().min(2, 'Enter make and model.').max(120),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;

export const updateVehicleStatusSchema = z
  .object({
    status: z.enum(VEHICLE_STATUSES),
    reason: z.string().trim().min(3).max(400).optional(),
  })
  .strict();

export type UpdateVehicleStatusInput = z.infer<typeof updateVehicleStatusSchema>;

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const setAvailabilitySchema = z
  .object({
    rules: z
      .array(
        z
          .object({
            dayOfWeek: z.number().int().min(0).max(6),
            startTime: z.string().regex(hhmmRegex, 'Use HH:MM 24-hour format.'),
            endTime: z.string().regex(hhmmRegex, 'Use HH:MM 24-hour format.'),
          })
          .strict()
          .refine((r) => r.startTime < r.endTime, {
            message: 'End time must be after start time.',
          }),
      )
      .max(28),
  })
  .strict();

export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;

export const createLeaveSchema = z
  .object({
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    reason: z.string().trim().max(400).optional().nullable(),
  })
  .strict()
  .refine((l) => new Date(l.endsAt).getTime() > new Date(l.startsAt).getTime(), {
    message: 'Leave end time must be after start time.',
    path: ['endsAt'],
  });

export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;

export const createLessonSchema = z
  .object({
    enrolmentId: uuidSchema,
    instructorId: uuidSchema,
    vehicleId: uuidSchema,
    entitlementType: z.enum(ENTITLEMENT_TYPES).default('PRACTICAL'),
    startsAt: z.string().datetime({ offset: true }),
    pickupAddress: z.string().trim().max(400).optional().nullable(),
    preferredInstructorNote: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const createTrialBookingSchema = z
  .object({
    instructorId: uuidSchema,
    vehicleId: uuidSchema,
    startsAt: z.string().datetime({ offset: true }),
    durationMinutes: z.number().int().min(15).max(90).default(30),
    preferredInstructorNote: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export type CreateTrialBookingInput = z.infer<typeof createTrialBookingSchema>;

export type CreateLessonInput = z.infer<typeof createLessonSchema>;

export const rescheduleLessonSchema = z
  .object({
    startsAt: z.string().datetime({ offset: true }),
    instructorId: uuidSchema.optional(),
    vehicleId: uuidSchema.optional(),
    reason: z.string().trim().min(3, 'Provide a reason for rescheduling.').max(400),
  })
  .strict();

export type RescheduleLessonInput = z.infer<typeof rescheduleLessonSchema>;

export const cancelLessonSchema = z
  .object({
    reason: z.string().trim().min(3, 'Provide a cancellation reason.').max(400),
    waiveLateConsumption: z.boolean().optional(),
    exceptionReason: z.string().trim().min(3).max(400).optional(),
  })
  .strict()
  .refine((d) => !d.waiveLateConsumption || Boolean(d.exceptionReason?.trim()), {
    message: 'Provide an exception reason when waiving late cancellation consumption.',
    path: ['exceptionReason'],
  });

export type CancelLessonInput = z.infer<typeof cancelLessonSchema>;

export const completeLessonSchema = z
  .object({
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export type CompleteLessonInput = z.infer<typeof completeLessonSchema>;

export const listLessonsQuerySchema = paginationQuerySchema.extend({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(LESSON_STATUSES).optional(),
  instructorId: uuidSchema.optional(),
  learnerId: uuidSchema.optional(),
});

export type ListLessonsQuery = z.infer<typeof listLessonsQuerySchema>;
