import { useCallback, useEffect, useState } from 'react';
import {
  PERMISSIONS,
  REPORT_EXPORT_TYPES,
  type DashboardOverviewDTO,
  type ReportExportType,
} from '@firstgear/shared';
import { AlertCircle, Download, Printer } from 'lucide-react';
import { ApiClientError, apiRequest, formatInrPaise, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

const EXPORT_LABELS: Record<ReportExportType, string> = {
  learners: 'Learners CSV',
  enquiries: 'Enquiries CSV',
  payments: 'Payments CSV',
  fleet_expenses: 'Fleet Expenses CSV',
  rto_outcomes: 'RTO Outcomes CSV',
  lessons: 'Lessons CSV',
};

export function ReportsPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canView = hasPermission(PERMISSIONS.REPORT_VIEW);
  const canExport = hasPermission(PERMISSIONS.REPORT_EXPORT);

  const [overview, setOverview] = useState<DashboardOverviewDTO | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ReportExportType | null>(null);

  const buildDateQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }, [dateFrom, dateTo]);

  const loadOverview = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: DashboardOverviewDTO }>(
        `/reports/overview${buildDateQuery()}`,
      );
      setOverview(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [canView, buildDateQuery]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (!canView) return <ForbiddenPage />;

  const handleExportCsv = async (type: ReportExportType) => {
    setError(null);
    setExporting(type);
    try {
      const params = new URLSearchParams({ type });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await fetch(`/api/v1/reports/export?${params.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('Export request was denied or failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `firstgear-${type}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast('success', `Downloaded ${EXPORT_LABELS[type]}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to export CSV.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Analytics & Compliance"
        title="Reports & Exports"
        subtitle="Real-time branch overview distinguishing billed revenue, collected payments, refunds, and outstanding balances."
        actions={
          <button type="button" className="fg-btn" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        }
      />

      <section className="fg-card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="fg-field" style={{ minWidth: 160 }}>
            <span className="fg-label">From date (IST)</span>
            <input
              type="date"
              className="fg-input"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </label>
          <label className="fg-field" style={{ minWidth: 160 }}>
            <span className="fg-label">To date (IST)</span>
            <input
              type="date"
              className="fg-input"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              className="fg-btn"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
            >
              Clear filter
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading || !overview ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '35%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="fg-small fg-muted">
            Generated {formatIstDateTime(overview.generatedAt)} ({overview.timezone})
          </div>

          <section className="fg-card">
            <h2 className="fg-h3" style={{ marginBottom: 12 }}>Financial Reconciliation (FR-REPORT-07)</h2>
            <div className="fg-table-wrap">
              <table className="fg-table">
                <tbody>
                  <tr>
                    <td>Total Billed ({overview.finance.invoiceCount} invoice(s))</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatInrPaise(overview.finance.billedPaise)}</td>
                  </tr>
                  <tr>
                    <td>Gross Collected ({overview.finance.paymentCount} payment(s))</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(overview.finance.grossCollectedPaise)}</td>
                  </tr>
                  <tr>
                    <td>Refunded</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(overview.finance.refundedPaise)}</td>
                  </tr>
                  <tr>
                    <td><strong>Net Collected</strong></td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--fg-success)' }}>
                      {formatInrPaise(overview.finance.netCollectedPaise)}
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Outstanding Balance</strong></td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatInrPaise(overview.finance.outstandingPaise)}</td>
                  </tr>
                  <tr>
                    <td>Overdue Installments</td>
                    <td style={{ textAlign: 'right' }}>
                      <StatusBadge
                        tone={overview.finance.overdueInstallmentsCount > 0 ? 'danger' : 'success'}
                        label={`${overview.finance.overdueInstallmentsCount} overdue`}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <div className="fg-grid-cards">
            <section className="fg-card">
              <h2 className="fg-h3" style={{ marginBottom: 10 }}>Operations</h2>
              <div className="fg-small" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div>Lessons today: <strong>{overview.operations.lessonsToday}</strong> ({overview.operations.completedLessonsToday} completed)</div>
                <div>Upcoming lessons: <strong>{overview.operations.upcomingLessons}</strong></div>
                <div>Instructor absences today: <strong>{overview.operations.activeLeavesToday}</strong></div>
                <div>Unavailable vehicles: <strong>{overview.operations.unavailableVehicles} / {overview.operations.totalVehicles}</strong></div>
                <div>Active learners / enrolments: <strong>{overview.operations.activeLearners} / {overview.operations.activeEnrolments}</strong></div>
                <div>Pending enquiries: <strong>{overview.operations.pendingEnquiries}</strong> of {overview.operations.totalEnquiries}</div>
                <div>
                  Enquiry conversion:{' '}
                  <strong>
                    {overview.operations.enquiryConversionRatePct !== null
                      ? `${overview.operations.enquiryConversionRatePct}%`
                      : 'Insufficient data'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="fg-card">
              <h2 className="fg-h3" style={{ marginBottom: 10 }}>Fleet Operating Costs</h2>
              <div className="fg-small" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div>Maintenance &amp; repairs: <strong>{formatInrPaise(overview.fleet.maintenancePaise)}</strong></div>
                <div>Fuel expenses: <strong>{formatInrPaise(overview.fleet.fuelPaise)}</strong></div>
                <div>Traffic fines: <strong>{formatInrPaise(overview.fleet.finesPaise)}</strong></div>
                <div>Total operating cost: <strong>{formatInrPaise(overview.fleet.totalOperatingCostPaise)}</strong></div>
                <div>Open vehicle incidents: <strong>{overview.fleet.openIncidentsCount}</strong></div>
              </div>
            </section>

            <section className="fg-card">
              <h2 className="fg-h3" style={{ marginBottom: 10 }}>RTO &amp; Test Outcomes</h2>
              <div className="fg-small" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div>Total RTO cases: <strong>{overview.rto.totalCases}</strong></div>
                <div>Scheduled tests: <strong>{overview.rto.testsScheduled}</strong></div>
                <div>Passed / Failed: <strong>{overview.rto.testsPassed} / {overview.rto.testsFailed}</strong></div>
                <div>
                  First-attempt pass rate:{' '}
                  <strong>
                    {overview.rto.firstAttemptPassRatePct !== null
                      ? `${overview.rto.firstAttemptPassRatePct}% (${overview.rto.firstAttemptPassed}/${overview.rto.firstAttemptTotal})`
                      : 'Insufficient data'}
                  </strong>
                </div>
              </div>
            </section>
          </div>

          {canExport && (
            <section className="fg-card">
              <h2 className="fg-h3" style={{ marginBottom: 6 }}>Safe CSV Exports (Admin Only)</h2>
              <p className="fg-small fg-muted" style={{ margin: '0 0 12px' }}>
                Exports are audited and protected against spreadsheet formula injection.
              </p>
              <div className="fg-row-actions">
                {REPORT_EXPORT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="fg-btn"
                    disabled={exporting === type}
                    onClick={() => void handleExportCsv(type)}
                  >
                    <Download size={15} aria-hidden="true" />
                    <span>{exporting === type ? 'Exporting…' : EXPORT_LABELS[type]}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
