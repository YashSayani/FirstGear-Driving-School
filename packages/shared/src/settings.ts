import { z } from 'zod';

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const holidayEntrySchema = z
  .object({
    date: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format.'),
    label: z.string().trim().min(1, 'Holiday label is required.').max(80),
  })
  .strict();

export const operatingHoursSchema = z
  .object({
    start: z.string().regex(hhmmRegex, 'Use HH:MM (24-hour) format.'),
    end: z.string().regex(hhmmRegex, 'Use HH:MM (24-hour) format.'),
    timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  })
  .strict()
  .refine((val) => val.start < val.end, {
    message: 'Closing time must be later than opening time.',
    path: ['end'],
  });

export const updateSchedulingSettingsSchema = z
  .object({
    operatingHours: operatingHoursSchema.optional(),
    pickupTravelBufferMinutes: z.number().int().min(0).max(180).optional(),
    holidays: z.array(holidayEntrySchema).max(200).optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.operatingHours !== undefined ||
      val.pickupTravelBufferMinutes !== undefined ||
      val.holidays !== undefined,
    { message: 'Provide at least one setting to update.' },
  );

export type HolidayEntry = z.infer<typeof holidayEntrySchema>;
export type OperatingHoursConfig = z.infer<typeof operatingHoursSchema>;
export type UpdateSchedulingSettingsInput = z.infer<typeof updateSchedulingSettingsSchema>;

export interface FlaggedLessonConflictDTO {
  lessonId: string;
  startsAt: string;
  endsAt: string;
  learnerName: string;
  reason: string;
}

export interface PolicyPlaceholderDTO {
  key: string;
  status: string;
  value: Record<string, unknown>;
  updatedAt: string;
}

export interface SchedulingSettingsDTO {
  branchId: string;
  operatingHours: OperatingHoursConfig;
  pickupTravelBufferMinutes: number;
  holidays: HolidayEntry[];
  pendingPolicies: PolicyPlaceholderDTO[];
  flaggedConflicts: FlaggedLessonConflictDTO[];
  updatedAt: string | null;
}

export interface ReminderDispatchResultDTO {
  targetDateIst: string;
  activeLessonsScanned: number;
  createdCount: number;
  skippedDuplicatesCount: number;
}
