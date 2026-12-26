import { describe, expect, it } from 'vitest';
import {
  buildCsvDocument,
  escapeCsvCell,
  reportExportQuerySchema,
} from '../src/index.js';

describe('Phase 8 reporting & CSV safety', () => {
  it('neutralizes spreadsheet formula injection characters (CWE-1236)', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(escapeCsvCell('+1+2')).toBe("'+1+2");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell('Priya Deshmukh')).toBe('Priya Deshmukh');
  });

  it('builds RFC 4180 CSV documents with CRLF line endings', () => {
    const csv = buildCsvDocument(['Name', 'Amount'], [['Asha', '100.00'], ['=EVIL', '200.00']]);
    expect(csv).toBe("Name,Amount\r\nAsha,100.00\r\n'=EVIL,200.00\r\n");
  });

  it('validates allowed report export types strictly', () => {
    expect(reportExportQuerySchema.safeParse({ type: 'payments' }).success).toBe(true);
    expect(reportExportQuerySchema.safeParse({ type: 'secrets' }).success).toBe(false);
    expect(reportExportQuerySchema.safeParse({ type: 'payments', extra: 'x' }).success).toBe(false);
  });
});
