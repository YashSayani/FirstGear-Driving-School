import { z } from 'zod';

export const openingBalanceRowSchema = z
  .object({
    learnerCode: z.string().trim().min(2).max(32),
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(24),
    courseCode: z.string().trim().min(2).max(40),
    openingRemainingSessions: z.number().int().min(0).max(200),
    openingBilledPaise: z.number().int().min(0).max(50_000_000),
    openingPaidPaise: z.number().int().min(0).max(50_000_000),
  })
  .strict()
  .refine((r) => r.openingPaidPaise <= r.openingBilledPaise, {
    message: 'Opening paid amount cannot exceed opening billed amount.',
    path: ['openingPaidPaise'],
  });

export const openingBalanceImportSchema = z
  .object({
    dryRun: z.boolean().default(true),
    rows: z.array(openingBalanceRowSchema).min(1).max(500),
  })
  .strict();

export type OpeningBalanceRowInput = z.infer<typeof openingBalanceRowSchema>;
export type OpeningBalanceImportInput = z.infer<typeof openingBalanceImportSchema>;

export interface OpeningBalanceImportResultDTO {
  dryRun: boolean;
  committed: boolean;
  totalRows: number;
  validRows: number;
  errors: Array<{ rowIndex: number; learnerCode: string; message: string }>;
  totals: {
    sessionsToGrant: number;
    billedPaise: number;
    paidPaise: number;
    outstandingPaise: number;
  };
}
