import { z } from 'zod';
import {
  emailSchema,
  paginationQuerySchema,
  passwordPolicySchema,
  phoneSchema,
  uuidSchema,
} from './schemas.js';

export const VEHICLE_CATEGORIES = ['TWO_WHEELER', 'CAR'] as const;
export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export const ENTITLEMENT_TYPES = [
  'PRACTICAL',
  'THEORY',
  'SIMULATOR',
  'LICENCE_ASSISTANCE',
] as const;
export type EntitlementType = (typeof ENTITLEMENT_TYPES)[number];

export const ENQUIRY_SOURCES = ['CALL', 'WALK_IN', 'WHATSAPP', 'WEB', 'OTHER'] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const ENQUIRY_STATUSES = [
  'NEW',
  'CONTACTED',
  'TRIAL_REQUESTED',
  'TRIAL_SCHEDULED',
  'CONVERTED',
  'LOST',
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const INSTRUCTOR_SHIFTS = ['MORNING', 'EVENING', 'BOTH'] as const;
export type InstructorShift = (typeof INSTRUCTOR_SHIFTS)[number];

export const EMPLOYMENT_STATUSES = ['ACTIVE', 'ON_LEAVE', 'INACTIVE'] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

export const DOCUMENT_TYPES = [
  'ID_PROOF',
  'ADDRESS_PROOF',
  'PHOTO',
  'LEARNER_LICENCE',
  'SIGNED_ENROLMENT_FORM',
  'OTHER',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const ENROLMENT_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
export type EnrolmentStatus = (typeof ENROLMENT_STATUSES)[number];

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB
export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------
export interface CourseEntitlementDTO {
  entitlementType: EntitlementType;
  quantity: number;
}

export interface CourseDTO {
  id: string;
  branchId: string;
  code: string;
  name: string;
  description: string | null;
  vehicleCategory: VehicleCategory;
  basePricePaise: number;
  lessonDurationMinutes: number;
  isActive: boolean;
  entitlements: CourseEntitlementDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface InstructorDTO {
  id: string;
  branchId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  employmentStatus: EmploymentStatus;
  shift: InstructorShift;
  vehicleCategories: VehicleCategory[];
  qualifications: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryFollowupDTO {
  id: string;
  enquiryId: string;
  staffUserId: string | null;
  staffName: string | null;
  outcome: string;
  notes: string | null;
  nextFollowUpDate: string | null;
  createdAt: string;
}

export interface EnquiryDTO {
  id: string;
  branchId: string;
  fullName: string;
  phone: string;
  preferredContactMethod: string | null;
  source: EnquirySource;
  interestedCourseId: string | null;
  interestedCourseName: string | null;
  vehicleCategory: VehicleCategory | null;
  preferredSchedule: string | null;
  pickupRequired: boolean;
  notes: string | null;
  status: EnquiryStatus;
  assignedStaffUserId: string | null;
  assignedStaffName: string | null;
  followUpDate: string | null;
  convertedLearnerId: string | null;
  followups?: EnquiryFollowupDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface EntitlementBalanceDTO {
  entitlementType: EntitlementType;
  purchased: number;
  consumed: number;
  remaining: number;
}

export interface EnrolmentDTO {
  id: string;
  branchId: string;
  learnerId: string;
  courseId: string;
  sourceEnquiryId: string | null;
  courseCodeSnapshot: string;
  courseNameSnapshot: string;
  vehicleCategorySnapshot: VehicleCategory;
  agreedPricePaise: number;
  lessonDurationMinutesSnapshot: number;
  status: EnrolmentStatus;
  enrolmentFormAcceptedAt: string | null;
  balances: EntitlementBalanceDTO[];
  createdAt: string;
}

export interface DocumentDTO {
  id: string;
  branchId: string;
  learnerId: string;
  documentType: DocumentType;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface LearnerDTO {
  id: string;
  branchId: string;
  learnerCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  pickupRequired: boolean;
  pickupAddress: string | null;
  pickupNotes: string | null;
  isActive: boolean;
  activeEnrolmentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LearnerDetailDTO extends LearnerDTO {
  enrolments: EnrolmentDTO[];
  documents: DocumentDTO[];
  enquiries: EnquiryDTO[];
}

// ---------------------------------------------------------------------------
// Zod Validation Schemas (strict where mutating sensitive records)
// ---------------------------------------------------------------------------
export const courseEntitlementInputSchema = z
  .object({
    entitlementType: z.enum(ENTITLEMENT_TYPES),
    quantity: z.number().int().min(1).max(200),
  })
  .strict();

export const createCourseSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{2,40}$/, 'Use 2-40 uppercase letters, numbers, hyphens or underscores.'),
    name: z.string().trim().min(2, 'Enter a course name.').max(120),
    description: z.string().trim().max(600).optional().nullable(),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES),
    basePricePaise: z
      .number()
      .int('Price must be integer paise.')
      .min(0, 'Price cannot be negative.')
      .max(100_000_000),
    lessonDurationMinutes: z.number().int().min(15).max(240),
    entitlements: z
      .array(courseEntitlementInputSchema)
      .min(1, 'Add at least one included entitlement.')
      .refine(
        (items) => new Set(items.map((i) => i.entitlementType)).size === items.length,
        'Duplicate entitlement types are not allowed.',
      ),
  })
  .strict();

export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export const updateCourseSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(600).optional().nullable(),
    basePricePaise: z.number().int().min(0).max(100_000_000).optional(),
    lessonDurationMinutes: z.number().int().min(15).max(240).optional(),
    isActive: z.boolean().optional(),
    entitlements: z
      .array(courseEntitlementInputSchema)
      .min(1)
      .refine(
        (items) => new Set(items.map((i) => i.entitlementType)).size === items.length,
        'Duplicate entitlement types are not allowed.',
      )
      .optional(),
  })
  .strict();

export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

export const createInstructorSchema = z
  .object({
    userId: uuidSchema,
    shift: z.enum(INSTRUCTOR_SHIFTS),
    vehicleCategories: z
      .array(z.enum(VEHICLE_CATEGORIES))
      .min(1, 'Select at least one vehicle category.'),
    qualifications: z.string().trim().max(400).optional().nullable(),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

export type CreateInstructorInput = z.infer<typeof createInstructorSchema>;

export const updateInstructorSchema = z
  .object({
    employmentStatus: z.enum(EMPLOYMENT_STATUSES).optional(),
    shift: z.enum(INSTRUCTOR_SHIFTS).optional(),
    vehicleCategories: z.array(z.enum(VEHICLE_CATEGORIES)).min(1).optional(),
    qualifications: z.string().trim().max(400).optional().nullable(),
    notes: z.string().trim().max(600).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict();

export type UpdateInstructorInput = z.infer<typeof updateInstructorSchema>;

export const createEnquirySchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter the prospect name.').max(120),
    phone: phoneSchema,
    preferredContactMethod: z.string().trim().max(40).optional().nullable(),
    source: z.enum(ENQUIRY_SOURCES),
    interestedCourseId: uuidSchema.optional().nullable(),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional().nullable(),
    preferredSchedule: z.string().trim().max(160).optional().nullable(),
    pickupRequired: z.boolean().default(false),
    notes: z.string().trim().max(1000).optional().nullable(),
    followUpDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.').optional().nullable(),
    assignedStaffUserId: uuidSchema.optional().nullable(),
  })
  .strict();

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;

export const updateEnquirySchema = z
  .object({
    status: z.enum(ENQUIRY_STATUSES).optional(),
    interestedCourseId: uuidSchema.optional().nullable(),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional().nullable(),
    preferredSchedule: z.string().trim().max(160).optional().nullable(),
    pickupRequired: z.boolean().optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
    followUpDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    assignedStaffUserId: uuidSchema.optional().nullable(),
  })
  .strict();

export type UpdateEnquiryInput = z.infer<typeof updateEnquirySchema>;

export const createFollowupSchema = z
  .object({
    outcome: z.string().trim().min(2, 'Record the follow-up outcome.').max(200),
    notes: z.string().trim().max(1000).optional().nullable(),
    nextFollowUpDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    nextStatus: z.enum(['CONTACTED', 'TRIAL_REQUESTED', 'TRIAL_SCHEDULED', 'LOST']).optional(),
  })
  .strict();

export type CreateFollowupInput = z.infer<typeof createFollowupSchema>;

export const convertEnquirySchema = z
  .object({
    courseId: uuidSchema.optional().nullable(),
    email: emailSchema.optional().nullable(),
    dateOfBirth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    address: z.string().trim().max(400).optional().nullable(),
    emergencyContactName: z.string().trim().max(120).optional().nullable(),
    emergencyContactPhone: phoneSchema.optional().nullable(),
    pickupAddress: z.string().trim().max(400).optional().nullable(),
    pickupNotes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export type ConvertEnquiryInput = z.infer<typeof convertEnquirySchema>;

export const learnerPortalAccountSchema = z
  .object({
    email: emailSchema,
    password: passwordPolicySchema,
  })
  .strict();

export const learnerGuardianAccountSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter the parent / guardian name.').max(120),
    email: emailSchema,
    password: passwordPolicySchema,
    phone: phoneSchema.optional().nullable(),
    relationship: z
      .string()
      .trim()
      .min(2, 'Enter the relationship (e.g., Mother, Father, Guardian).')
      .max(40),
    // Conservative default per PRD §4.5 / OD-09
    canViewPayments: z.boolean().default(false),
    consentNotes: z
      .string()
      .trim()
      .min(3, 'Record how learner/guardian consent was obtained.')
      .max(400)
      .default('Consent recorded during learner registration.'),
  })
  .strict();

const createLearnerBaseSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter the learner name.').max(120),
    phone: phoneSchema,
    email: emailSchema.optional().nullable(),
    dateOfBirth: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    address: z.string().trim().max(400).optional().nullable(),
    emergencyContactName: z.string().trim().max(120).optional().nullable(),
    emergencyContactPhone: phoneSchema.optional().nullable(),
    pickupRequired: z.boolean().default(false),
    pickupAddress: z.string().trim().max(400).optional().nullable(),
    pickupNotes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const createLearnerSchema = createLearnerBaseSchema
  .extend({
    portalAccount: learnerPortalAccountSchema.optional(),
    guardianAccount: learnerGuardianAccountSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.portalAccount &&
      data.guardianAccount &&
      data.portalAccount.email === data.guardianAccount.email
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['guardianAccount', 'email'],
        message: 'Parent / guardian login email must be different from learner login email.',
      });
    }
  });

export type CreateLearnerInput = z.infer<typeof createLearnerSchema>;

export const updateLearnerSchema = createLearnerBaseSchema.partial().strict();
export type UpdateLearnerInput = z.infer<typeof updateLearnerSchema>;

export const createEnrolmentSchema = z
  .object({
    courseId: uuidSchema,
  })
  .strict();

export type CreateEnrolmentInput = z.infer<typeof createEnrolmentSchema>;

export const reviewDocumentSchema = z
  .object({
    status: z.enum(['VERIFIED', 'REJECTED']),
    rejectionReason: z.string().trim().min(3, 'Provide a rejection reason.').max(400).optional(),
  })
  .strict()
  .refine((data) => data.status !== 'REJECTED' || Boolean(data.rejectionReason?.trim()), {
    message: 'A rejection reason is required when rejecting a document.',
    path: ['rejectionReason'],
  });

export type ReviewDocumentInput = z.infer<typeof reviewDocumentSchema>;

export const listEnquiriesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(ENQUIRY_STATUSES).optional(),
});
export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;

export const listLearnersQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ListLearnersQuery = z.infer<typeof listLearnersQuerySchema>;

export const duplicateEnquiryQuerySchema = z.object({
  phone: z.string().trim().min(4).max(30),
});
