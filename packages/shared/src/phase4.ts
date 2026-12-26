import { z } from 'zod';

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const LESSON_OUTCOMES = ['COMPLETED', 'NO_SHOW', 'DISRUPTED'] as const;
export type LessonOutcome = (typeof LESSON_OUTCOMES)[number];

export const DISRUPTION_RESOLUTIONS = [
  'PENDING_REVIEW',
  'RESCHEDULED',
  'PARTIAL_CREDIT',
  'CONSUMED',
] as const;
export type DisruptionResolution = (typeof DISRUPTION_RESOLUTIONS)[number];

export const SKILL_CODES = [
  'STEERING',
  'CLUTCH_CONTROL',
  'GEAR_SHIFTING',
  'BRAKING',
  'PARKING',
  'HILL_START',
  'REVERSING',
  'ROAD_AWARENESS',
  'ROAD_SAFETY',
] as const;
export type SkillCode = (typeof SKILL_CODES)[number];

export const SKILL_LABELS: Record<SkillCode, string> = {
  STEERING: 'Steering',
  CLUTCH_CONTROL: 'Clutch Control',
  GEAR_SHIFTING: 'Gear Shifting',
  BRAKING: 'Braking',
  PARKING: 'Parking',
  HILL_START: 'Hill Start',
  REVERSING: 'Reversing',
  ROAD_AWARENESS: 'Road Awareness',
  ROAD_SAFETY: 'Road Safety',
};

export interface SkillAssessmentDTO {
  skillCode: SkillCode;
  rating: number; // 1..5 configurable baseline (OD-15 policy pending)
  comment: string | null;
}

export interface LessonRecordDTO {
  id: string;
  lessonId: string;
  branchId: string;
  learnerId: string;
  instructorId: string;
  instructorName: string;
  lessonStartsAt: string;
  attendanceStatus: AttendanceStatus;
  outcome: LessonOutcome;
  elapsedMinutes: number | null;
  disruptionResolution: DisruptionResolution | null;
  topicsPractised: string | null;
  notes: string | null;
  privateNotes: string | null;
  nextSteps: string | null;
  sessionConsumed: boolean;
  overrideReason: string | null;
  overriddenAt: string | null;
  skills: SkillAssessmentDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface SkillSummaryDTO {
  skillCode: SkillCode;
  label: string;
  latestRating: number;
  averageRating: number;
  assessmentCount: number;
}

export interface LearnerProgressSummaryDTO {
  learnerId: string;
  totals: {
    completed: number;
    noShow: number;
    disrupted: number;
    recorded: number;
  };
  skills: SkillSummaryDTO[];
  records: LessonRecordDTO[];
  ratingScalePolicy: 'POLICY_PENDING_1_TO_5';
}

export const skillRatingInputSchema = z
  .object({
    skillCode: z.enum(SKILL_CODES),
    rating: z.number().int('Rating must be a whole number.').min(1).max(5),
    comment: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const recordLessonSchema = z
  .object({
    attendanceStatus: z.enum(ATTENDANCE_STATUSES),
    outcome: z.enum(LESSON_OUTCOMES),
    elapsedMinutes: z.number().int().min(0).max(240).optional().nullable(),
    topicsPractised: z.string().trim().max(500).optional().nullable(),
    notes: z.string().trim().max(1500).optional().nullable(),
    privateNotes: z.string().trim().max(1500).optional().nullable(),
    nextSteps: z.string().trim().max(500).optional().nullable(),
    skills: z
      .array(skillRatingInputSchema)
      .max(SKILL_CODES.length)
      .default([])
      .refine(
        (items) => new Set(items.map((i) => i.skillCode)).size === items.length,
        'Each skill can only be rated once per lesson.',
      ),
    overrideReason: z.string().trim().min(3).max(400).optional(),
  })
  .strict();

export type RecordLessonInput = z.infer<typeof recordLessonSchema>;
