import { z } from 'zod';

export const REPORT_EXPORT_TYPES = [
  'learners',
  'enquiries',
  'payments',
  'fleet_expenses',
  'rto_outcomes',
  'lessons',
] as const;
export type ReportExportType = (typeof REPORT_EXPORT_TYPES)[number];

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const reportDateRangeQuerySchema = z
  .object({
    dateFrom: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format.').optional(),
    dateTo: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format.').optional(),
  })
  .strict()
  .refine((v) => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo, {
    message: 'Start date must be on or before end date.',
    path: ['dateTo'],
  });

export const reportExportQuerySchema = z
  .object({
    type: z.enum(REPORT_EXPORT_TYPES),
    dateFrom: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format.').optional(),
    dateTo: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format.').optional(),
  })
  .strict()
  .refine((v) => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo, {
    message: 'Start date must be on or before end date.',
    path: ['dateTo'],
  });

export interface DashboardOverviewDTO {
  generatedAt: string;
  timezone: string;
  operations: {
    lessonsToday: number;
    upcomingLessons: number;
    completedLessonsToday: number;
    activeLeavesToday: number;
    unavailableVehicles: number;
    totalVehicles: number;
    pendingEnquiries: number;
    totalEnquiries: number;
    convertedEnquiries: number;
    enquiryConversionRatePct: number | null;
    activeLearners: number;
    activeEnrolments: number;
  };
  finance: {
    billedPaise: number;
    grossCollectedPaise: number;
    refundedPaise: number;
    netCollectedPaise: number;
    outstandingPaise: number;
    overdueInstallmentsCount: number;
    invoiceCount: number;
    paymentCount: number;
  };
  fleet: {
    maintenancePaise: number;
    fuelPaise: number;
    finesPaise: number;
    totalOperatingCostPaise: number;
    openIncidentsCount: number;
  };
  rto: {
    totalCases: number;
    testsPassed: number;
    testsFailed: number;
    testsScheduled: number;
    firstAttemptTotal: number;
    firstAttemptPassed: number;
    firstAttemptPassRatePct: number | null;
  };
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and formats RFC 4180 CSV cells.
 * Any value starting with =, +, -, @, tab, or carriage return is prefixed with a single quote.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
