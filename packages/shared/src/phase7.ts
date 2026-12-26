import { z } from 'zod';
import { uuidSchema } from './schemas.js';

// ---------------------------------------------------------------------------
// RTO & Learner Licence Workflow (FR-RTO-01..09, BR-08, OD-14 manual baseline)
// ---------------------------------------------------------------------------
export const LICENCE_STATUSES = ['NOT_APPLIED', 'APPLIED', 'ISSUED', 'EXPIRED'] as const;
export type LicenceStatus = (typeof LICENCE_STATUSES)[number];

export const FORM_ASSISTANCE_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type FormAssistanceStatus = (typeof FORM_ASSISTANCE_STATUSES)[number];

export const TEST_RESULTS = [
  'NOT_SCHEDULED',
  'SCHEDULED',
  'PASSED',
  'FAILED',
  'RESCHEDULED',
  'UNKNOWN',
] as const;
export type TestResult = (typeof TEST_RESULTS)[number];

export interface TestAppointmentDTO {
  id: string;
  rtoCaseId: string;
  learnerId: string;
  appointmentDate: string;
  appointmentTime: string | null;
  vehicleId: string | null;
  vehicleRegNo: string | null;
  result: TestResult;
  attemptNumber: number;
  feedbackRequested: boolean;
  notes: string | null;
  createdAt: string;
}

export interface RtoCaseDTO {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerCode: string;
  enrolmentId: string | null;
  licenceStatus: LicenceStatus;
  llNumber: string | null;
  applicationDate: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  // Reminder calculation per brief (issue_date + 30 days) — NOT legal advice (BR-08)
  earliestTestEligibleDate: string | null;
  expiryWarning: 'OK' | 'EXPIRING_SOON' | 'EXPIRED' | 'UNKNOWN';
  formAssistanceStatus: FormAssistanceStatus;
  docsCollected: boolean;
  notes: string | null;
  appointments: TestAppointmentDTO[];
  updatedAt: string;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.');

export const upsertRtoCaseSchema = z
  .object({
    learnerId: uuidSchema,
    enrolmentId: uuidSchema.optional().nullable(),
    licenceStatus: z.enum(LICENCE_STATUSES).default('NOT_APPLIED'),
    llNumber: z.string().trim().max(60).optional().nullable(),
    applicationDate: isoDate.optional().nullable(),
    issueDate: isoDate.optional().nullable(),
    expiryDate: isoDate.optional().nullable(),
    formAssistanceStatus: z.enum(FORM_ASSISTANCE_STATUSES).default('NOT_STARTED'),
    docsCollected: z.boolean().default(false),
    notes: z.string().trim().max(800).optional().nullable(),
  })
  .strict();

export const updateRtoCaseSchema = z
  .object({
    licenceStatus: z.enum(LICENCE_STATUSES).optional(),
    llNumber: z.string().trim().max(60).optional().nullable(),
    applicationDate: isoDate.optional().nullable(),
    issueDate: isoDate.optional().nullable(),
    expiryDate: isoDate.optional().nullable(),
    formAssistanceStatus: z.enum(FORM_ASSISTANCE_STATUSES).optional(),
    docsCollected: z.boolean().optional(),
    notes: z.string().trim().max(800).optional().nullable(),
  })
  .strict();

export const createTestAppointmentSchema = z
  .object({
    appointmentDate: isoDate,
    appointmentTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.')
      .optional()
      .nullable(),
    vehicleId: uuidSchema.optional().nullable(),
    result: z.enum(TEST_RESULTS).default('SCHEDULED'),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

export const updateTestAppointmentSchema = z
  .object({
    appointmentDate: isoDate.optional(),
    appointmentTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.')
      .optional()
      .nullable(),
    vehicleId: uuidSchema.optional().nullable(),
    result: z.enum(TEST_RESULTS).optional(),
    feedbackRequested: z.boolean().optional(),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Theory Practice Tests (FR-THEORY-01..04)
// ---------------------------------------------------------------------------
export const THEORY_CATEGORIES = ['ROAD_SIGNS', 'TRAFFIC_RULES', 'SAFETY', 'SIGNALS'] as const;
export type TheoryCategory = (typeof THEORY_CATEGORIES)[number];

export interface TheoryQuestionDTO {
  id: string;
  category: TheoryCategory;
  prompt: string;
  options: string[];
  correctOptionIndex?: number; // stripped for learner quiz mode!
  explanation?: string | null; // stripped until after attempt
  isActive: boolean;
}

export interface TheoryAttemptDTO {
  id: string;
  learnerId: string | null;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  categoryBreakdown: Record<string, { total: number; correct: number }>;
  createdAt: string;
}

export const createTheoryQuestionSchema = z
  .object({
    category: z.enum(THEORY_CATEGORIES),
    prompt: z.string().trim().min(5, 'Enter a question prompt.').max(400),
    options: z.array(z.string().trim().min(1).max(160)).min(2).max(4),
    correctOptionIndex: z.number().int().min(0).max(3),
    explanation: z.string().trim().max(500).optional().nullable(),
  })
  .strict()
  .refine((val) => val.correctOptionIndex < val.options.length, {
    message: 'Correct option index must refer to an existing option.',
    path: ['correctOptionIndex'],
  });

export const updateTheoryQuestionSchema = z
  .object({
    isActive: z.boolean().optional(),
    prompt: z.string().trim().min(5).max(400).optional(),
    explanation: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const submitTheoryAttemptSchema = z
  .object({
    learnerId: uuidSchema.optional().nullable(),
    answers: z
      .array(
        z
          .object({
            questionId: uuidSchema,
            selectedOptionIndex: z.number().int().min(0).max(3),
          })
          .strict(),
      )
      .min(1, 'Answer at least one question.')
      .max(50),
  })
  .strict();

// ---------------------------------------------------------------------------
// Notifications & Outbox (FR-NOTIFY-01..04, 07, 08, OD-08)
// ---------------------------------------------------------------------------
export const NOTIFICATION_CHANNELS = ['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['PENDING', 'SENT', 'FAILED', 'READ'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export interface NotificationDTO {
  id: string;
  recipientUserId: string;
  eventType: string;
  channel: NotificationChannel;
  title: string;
  message: string;
  deliveryStatus: NotificationStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  readAt: string | null;
  createdAt: string;
}

export const createNotificationSchema = z
  .object({
    recipientUserId: uuidSchema,
    eventType: z.string().trim().min(3).max(80),
    channel: z.enum(NOTIFICATION_CHANNELS).default('IN_APP'),
    title: z.string().trim().min(2).max(160),
    message: z.string().trim().min(3).max(1000),
    dedupKey: z.string().trim().min(4).max(140),
  })
  .strict();

// ---------------------------------------------------------------------------
// Instructor Compensation (FR-COMP-01..04, OD-07)
// ---------------------------------------------------------------------------
export const COMPENSATION_MODELS = ['PER_LESSON', 'HOURLY', 'FIXED_SALARY_PENDING'] as const;
export type CompensationModel = (typeof COMPENSATION_MODELS)[number];

export const COMPENSATION_STATUSES = ['DRAFT', 'APPROVED', 'PAID'] as const;
export type CompensationStatus = (typeof COMPENSATION_STATUSES)[number];

export interface InstructorCompRuleDTO {
  id: string;
  instructorId: string;
  instructorName: string;
  model: CompensationModel;
  ratePaise: number;
  policyStatus: 'POLICY_PENDING' | 'CONFIGURED';
  notes: string | null;
  updatedAt: string;
}

export interface InstructorCompRecordDTO {
  id: string;
  instructorId: string;
  instructorName: string;
  periodStart: string;
  periodEnd: string;
  approvedLessonsCount: number;
  approvedMinutes: number;
  computedAmountPaise: number;
  adjustmentPaise: number;
  totalPayablePaise: number;
  adjustmentReason: string | null;
  status: CompensationStatus;
  approvedAt: string | null;
  createdAt: string;
}

export const upsertCompRuleSchema = z
  .object({
    model: z.enum(COMPENSATION_MODELS),
    ratePaise: z.number().int('Rate must be integer paise.').min(0).max(10_000_000),
    policyStatus: z.enum(['POLICY_PENDING', 'CONFIGURED']).default('POLICY_PENDING'),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const generateCompPeriodSchema = z
  .object({
    instructorId: uuidSchema,
    periodStart: isoDate,
    periodEnd: isoDate,
  })
  .strict()
  .refine((val) => val.periodEnd >= val.periodStart, {
    message: 'Period end date must be on or after start date.',
    path: ['periodEnd'],
  });

export const updateCompPeriodSchema = z
  .object({
    status: z.enum(COMPENSATION_STATUSES).optional(),
    adjustmentPaise: z.number().int().min(-10_000_000).max(10_000_000).optional(),
    adjustmentReason: z.string().trim().max(400).optional().nullable(),
  })
  .strict()
  .refine(
    (val) =>
      val.adjustmentPaise === undefined ||
      val.adjustmentPaise === 0 ||
      (val.adjustmentReason?.trim().length ?? 0) >= 3,
    {
      message: 'Provide a reason when applying a compensation adjustment.',
      path: ['adjustmentReason'],
    },
  );

// ---------------------------------------------------------------------------
// Parent / Guardian Links (FR-LEARNER-02, BR-09, OD-09)
// ---------------------------------------------------------------------------
export interface GuardianLinkDTO {
  id: string;
  learnerId: string;
  guardianUserId: string;
  guardianName: string;
  guardianEmail: string;
  relationship: string;
  canViewSchedule: boolean;
  canViewProgress: boolean;
  canViewPayments: boolean;
  consentRecordedAt: string;
  consentNotes: string | null;
  revokedAt: string | null;
}

export const createGuardianLinkSchema = z
  .object({
    guardianEmail: z.string().trim().email('Enter a valid guardian email address.').max(254),
    relationship: z.string().trim().min(2).max(40),
    canViewSchedule: z.boolean().default(true),
    canViewProgress: z.boolean().default(true),
    // Conservative default per PRD §4.5 / OD-09
    canViewPayments: z.boolean().default(false),
    consentNotes: z.string().trim().min(3, 'Record how learner/guardian consent was obtained.').max(400),
  })
  .strict();
