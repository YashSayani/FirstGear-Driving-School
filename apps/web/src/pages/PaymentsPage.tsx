import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  PAYMENT_METHODS,
  PERMISSIONS,
  type FinanceSummaryDTO,
  type InstallmentDTO,
  type InvoiceSummaryDTO,
  type LearnerDetailDTO,
  type LearnerDTO,
  type PaginatedResponse,
  type PaymentDTO,
  type PaymentMethod,
} from '@firstgear/shared';
import {
  AlertCircle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ApiClientError, apiRequest, formatInrPaise, formatIstDateTime, todayIstIso } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { GenericReceiptModal } from '../components/GenericReceiptModal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

interface DraftLine {
  lineType: 'SCHOOL_CHARGE' | 'GOVT_RTO_FEE' | 'OTHER_CHARGE';
  description: string;
  amountRupees: string;
  taxPercent: string;
}

interface DraftInstallment {
  amountRupees: string;
  dueDate: string;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `fg-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function toPaise(rupeesText: string): number | null {
  const num = Number(rupeesText);
  if (!Number.isFinite(num) || num <= 0) return null;
  const paise = Math.round(num * 100);
  return paise > 0 ? paise : null;
}

function paiseToRupeesInput(paise: number): string {
  if (paise <= 0) return '';
  const r = paise / 100;
  return r % 1 === 0 ? String(r) : r.toFixed(2);
}

function lineTypeLabel(type: string): string {
  if (type === 'SCHOOL_CHARGE') return 'School charge';
  if (type === 'GOVT_RTO_FEE') return 'Govt / RTO fee';
  if (type === 'OTHER_CHARGE') return 'Other charge';
  if (type === 'MANUAL_LATE_FEE') return 'Manual late fee';
  if (type === 'DISCOUNT') return 'Discount';
  return type;
}

function installmentTone(state: InstallmentDTO['computedState']) {
  if (state === 'PAID') return 'success' as const;
  if (state === 'OVERDUE') return 'danger' as const;
  if (state === 'PARTIAL') return 'warning' as const;
  return 'info' as const;
}

function paymentTone(status: PaymentDTO['computedStatus']) {
  if (status === 'PAID') return 'success' as const;
  if (status === 'PARTIALLY_REFUNDED') return 'warning' as const;
  if (status === 'REFUNDED' || status === 'REVERSED') return 'neutral' as const;
  if (status === 'FAILED') return 'danger' as const;
  return 'info' as const;
}

interface EnrolmentOption {
  id: string;
  label: string;
  courseName: string;
  agreedPricePaise: number;
}

function applyPlanPriceToLines(lines: DraftLine[], plan: EnrolmentOption): DraftLine[] {
  const description = `${plan.courseName} training fee`;
  const amountRupees = paiseToRupeesInput(plan.agreedPricePaise);
  const existingIdx = lines.findIndex((row) => row.lineType === 'SCHOOL_CHARGE');
  if (existingIdx >= 0) {
    return lines.map((row, idx) =>
      idx === existingIdx ? { ...row, description, amountRupees } : row,
    );
  }
  return [
    { lineType: 'SCHOOL_CHARGE', description, amountRupees, taxPercent: '0' },
    ...lines,
  ];
}

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.PAYMENT_READ);
  const canRecordOffline = hasPermission(PERMISSIONS.PAYMENT_RECORD_OFFLINE);
  const canManageInstallments = hasPermission(PERMISSIONS.INSTALLMENT_EXTEND_DUE_DATE);
  const canRefund = hasPermission(PERMISSIONS.PAYMENT_REFUND);

  const [summary, setSummary] = useState<FinanceSummaryDTO | null>(null);
  const [invoices, setInvoices] = useState<InvoiceSummaryDTO[]>([]);
  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'OVERDUE' | 'SETTLED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create Invoice modal
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [invLearnerId, setInvLearnerId] = useState('');
  const [invEnrolments, setInvEnrolments] = useState<EnrolmentOption[]>([]);
  const [invEnrolmentId, setInvEnrolmentId] = useState('');
  const [invLines, setInvLines] = useState<DraftLine[]>([
    { lineType: 'SCHOOL_CHARGE', description: 'Driving training tuition', amountRupees: '', taxPercent: '0' },
  ]);
  const [invNotes, setInvNotes] = useState('');

  // Record Offline Payment modal
  const [payTarget, setPayTarget] = useState<InvoiceSummaryDTO | null>(null);
  const [payAmountRupees, setPayAmountRupees] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payReference, setPayReference] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState('');

  // Installment Plan modal
  const [planTarget, setPlanTarget] = useState<InvoiceSummaryDTO | null>(null);
  const [draftInstallments, setDraftInstallments] = useState<DraftInstallment[]>([]);

  // Extend Due Date modal
  const [extendTarget, setExtendTarget] = useState<{ invoice: InvoiceSummaryDTO; inst: InstallmentDTO } | null>(null);
  const [extendDate, setExtendDate] = useState('');
  const [extendReason, setExtendReason] = useState('');

  // Manual Late Fee modal
  const [lateFeeTarget, setLateFeeTarget] = useState<InvoiceSummaryDTO | null>(null);
  const [lateFeeRupees, setLateFeeRupees] = useState('');
  const [lateFeeReason, setLateFeeReason] = useState('');

  // Issue Refund modal
  const [refundTarget, setRefundTarget] = useState<{ invoice: InvoiceSummaryDTO; payment: PaymentDTO } | null>(null);
  const [refundRupees, setRefundRupees] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [refundIdempotencyKey, setRefundIdempotencyKey] = useState('');

  // Printable Receipt modal
  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceSummaryDTO | null>(null);
  const [showGenericReceipt, setShowGenericReceipt] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadFinance = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const [sumRes, invRes] = await Promise.all([
        apiRequest<{ data: FinanceSummaryDTO }>('/finance/summary'),
        apiRequest<{ data: InvoiceSummaryDTO[] }>('/invoices?page=1&pageSize=50'),
      ]);
      setSummary(sumRes.data);
      setInvoices(invRes.data);
      setExpandedIds((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const initial: Record<string, boolean> = {};
        invRes.data.slice(0, 5).forEach((inv) => {
          initial[inv.id] = true;
        });
        return initial;
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load billing records.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  // Pre-fill Create Invoice when linked directly from LearnerDetailPage
  useEffect(() => {
    const qLearnerId = searchParams.get('learnerId');
    const qEnrolmentId = searchParams.get('enrolmentId');
    if (!canRecordOffline || !qLearnerId) return;
    setFormError(null);
    setInvLearnerId(qLearnerId);
    if (qEnrolmentId) setInvEnrolmentId(qEnrolmentId);
    setShowCreateInvoice(true);
    setSearchParams({}, { replace: true });
  }, [canRecordOffline, searchParams, setSearchParams]);

  useEffect(() => {
    if (!canRecordOffline || !showCreateInvoice) return;
    let active = true;
    void apiRequest<PaginatedResponse<LearnerDTO>>('/learners?page=1&pageSize=100')
      .then((res) => {
        if (active) setLearners(res.data);
      })
      .catch(() => {
        if (active) setLearners([]);
      });
    return () => {
      active = false;
    };
  }, [canRecordOffline, showCreateInvoice]);

  useEffect(() => {
    if (!invLearnerId) {
      setInvEnrolments([]);
      setInvEnrolmentId('');
      return;
    }
    let active = true;
    void apiRequest<{ data: LearnerDetailDTO }>(`/learners/${invLearnerId}`)
      .then((res) => {
        if (active) {
          const opts: EnrolmentOption[] = (res.data.enrolments ?? []).map((enr) => ({
            id: enr.id,
            courseName: enr.courseNameSnapshot,
            agreedPricePaise: enr.agreedPricePaise,
            label: `${enr.courseNameSnapshot} (${enr.status}) — ${formatInrPaise(enr.agreedPricePaise)}`,
          }));
          setInvEnrolments(opts);
          const preselected = invEnrolmentId
            ? opts.find((e) => e.id === invEnrolmentId)
            : undefined;
          const firstActive = (res.data.enrolments ?? []).find((e) => e.status === 'ACTIVE');
          const chosen =
            preselected ?? (firstActive ? opts.find((e) => e.id === firstActive.id) : undefined);
          if (chosen) {
            setInvEnrolmentId(chosen.id);
            setInvLines((current) => applyPlanPriceToLines(current, chosen));
          } else {
            setInvEnrolmentId('');
          }
        }
      })
      .catch(() => {
        if (active) {
          setInvEnrolments([]);
          setInvEnrolmentId('');
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invLearnerId]);

  if (!canRead) return <ForbiddenPage />;

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreateInvoice = () => {
    setFormError(null);
    setInvLearnerId('');
    setInvEnrolmentId('');
    setInvLines([
      { lineType: 'SCHOOL_CHARGE', description: 'Driving training tuition', amountRupees: '', taxPercent: '0' },
    ]);
    setInvNotes('');
    setShowCreateInvoice(true);
  };

  const handleCreateInvoice = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!invLearnerId) {
      setFormError('Select a learner.');
      return;
    }
    const parsedLines: Array<{
      lineType: 'SCHOOL_CHARGE' | 'GOVT_RTO_FEE' | 'OTHER_CHARGE';
      description: string;
      amountPaise: number;
      taxRateBps: number;
    }> = [];

    for (const line of invLines) {
      const desc = line.description.trim();
      const amountPaise = toPaise(line.amountRupees);
      const taxPct = Number(line.taxPercent || '0');
      if (desc.length < 2) {
        setFormError('Each line item needs a description (at least 2 characters).');
        return;
      }
      if (!amountPaise) {
        setFormError('Each line item must have a positive amount in ₹.');
        return;
      }
      if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 50) {
        setFormError('GST rate must be between 0% and 50%.');
        return;
      }
      parsedLines.push({
        lineType: line.lineType,
        description: desc,
        amountPaise,
        taxRateBps: Math.round(taxPct * 100),
      });
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: InvoiceSummaryDTO }>('/invoices', {
        method: 'POST',
        body: {
          learnerId: invLearnerId,
          ...(invEnrolmentId ? { enrolmentId: invEnrolmentId } : {}),
          lines: parsedLines,
          ...(invNotes.trim() ? { notes: invNotes.trim() } : {}),
        },
      });
      setShowCreateInvoice(false);
      setExpandedIds((prev) => ({ ...prev, [res.data.id]: true }));
      setFeedback(`Invoice ${res.data.invoiceNumber} created for ${res.data.learnerName}.`);
      pushToast('success', `Invoice ${res.data.invoiceNumber} created.`);
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const openRecordPayment = (inv: InvoiceSummaryDTO) => {
    setFormError(null);
    setPayTarget(inv);
    setPayAmountRupees(inv.outstandingPaise > 0 ? paiseToRupeesInput(inv.outstandingPaise) : '');
    setPayMethod('UPI');
    setPayReference('');
    setPayNotes('');
    setPayIdempotencyKey(makeIdempotencyKey());
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setFormError(null);
    const amountPaise = toPaise(payAmountRupees);
    if (!amountPaise) {
      setFormError('Enter a valid payment amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: { receiptNumber: string }; deduplicated?: boolean }>(
        '/payments',
        {
          method: 'POST',
          body: {
            invoiceId: payTarget.id,
            amountPaise,
            method: payMethod,
            ...(payReference.trim() ? { referenceNumber: payReference.trim() } : {}),
            idempotencyKey: payIdempotencyKey,
            ...(payNotes.trim() ? { notes: payNotes.trim() } : {}),
          },
        },
      );
      setPayTarget(null);
      const msg = res.deduplicated
        ? `Duplicate submission ignored — existing receipt ${res.data.receiptNumber} returned.`
        : `Payment recorded. Receipt ${res.data.receiptNumber} issued.`;
      setFeedback(msg);
      pushToast(res.deduplicated ? 'info' : 'success', msg);
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInstallmentPlan = (inv: InvoiceSummaryDTO) => {
    setFormError(null);
    setPlanTarget(inv);
    const today = todayIstIso();
    setDraftInstallments([
      { amountRupees: paiseToRupeesInput(inv.totalPaise), dueDate: today },
    ]);
  };

  const handleSaveInstallmentPlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!planTarget) return;
    setFormError(null);
    const parsed: Array<{ amountPaise: number; dueDate: string }> = [];
    for (const row of draftInstallments) {
      const amountPaise = toPaise(row.amountRupees);
      if (!amountPaise) {
        setFormError('Every installment must have a positive amount in ₹.');
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.dueDate)) {
        setFormError('Select a valid due date for every installment.');
        return;
      }
      parsed.push({ amountPaise, dueDate: row.dueDate });
    }
    const sum = parsed.reduce((s, r) => s + r.amountPaise, 0);
    if (sum !== planTarget.totalPaise) {
      setFormError(
        `Installments total ${formatInrPaise(sum)}, which must match the invoice total of ${formatInrPaise(planTarget.totalPaise)}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/invoices/${planTarget.id}/installments`, {
        method: 'POST',
        body: { installments: parsed },
      });
      setPlanTarget(null);
      setFeedback(`Installment schedule saved for ${planTarget.invoiceNumber}.`);
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save installment schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  const openExtendDueDate = (invoice: InvoiceSummaryDTO, inst: InstallmentDTO) => {
    setFormError(null);
    setExtendTarget({ invoice, inst });
    setExtendDate(inst.currentDueDate);
    setExtendReason('');
  };

  const handleExtendDueDate = async (e: FormEvent) => {
    e.preventDefault();
    if (!extendTarget) return;
    setFormError(null);
    if (extendReason.trim().length < 3) {
      setFormError('Provide a reason (at least 3 characters) for extending the due date.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/installments/${extendTarget.inst.id}/extensions`, {
        method: 'POST',
        body: {
          newDueDate: extendDate,
          reason: extendReason.trim(),
        },
      });
      setExtendTarget(null);
      setFeedback(
        `Installment #${extendTarget.inst.sequenceNo} due date updated; original due date preserved.`,
      );
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to extend due date.');
    } finally {
      setSubmitting(false);
    }
  };

  const openLateFee = (inv: InvoiceSummaryDTO) => {
    setFormError(null);
    setLateFeeTarget(inv);
    setLateFeeRupees('');
    setLateFeeReason('');
  };

  const handleAddLateFee = async (e: FormEvent) => {
    e.preventDefault();
    if (!lateFeeTarget) return;
    setFormError(null);
    const amountPaise = toPaise(lateFeeRupees);
    if (!amountPaise) {
      setFormError('Enter a valid late fee amount in ₹.');
      return;
    }
    if (lateFeeReason.trim().length < 3) {
      setFormError('Provide a reason (at least 3 characters) for applying a manual late fee.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(`/invoices/${lateFeeTarget.id}/late-fees`, {
        method: 'POST',
        body: {
          amountPaise,
          reason: lateFeeReason.trim(),
        },
      });
      setLateFeeTarget(null);
      setFeedback(`Manual late fee added to ${lateFeeTarget.invoiceNumber}.`);
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to add manual late fee.');
    } finally {
      setSubmitting(false);
    }
  };

  const openRefund = (invoice: InvoiceSummaryDTO, payment: PaymentDTO) => {
    setFormError(null);
    setRefundTarget({ invoice, payment });
    setRefundRupees(paiseToRupeesInput(payment.refundablePaise));
    setRefundReason('');
    setRefundRef('');
    setRefundIdempotencyKey(makeIdempotencyKey());
  };

  const handleIssueRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setFormError(null);
    const amountPaise = toPaise(refundRupees);
    if (!amountPaise) {
      setFormError('Enter a valid refund amount in ₹.');
      return;
    }
    if (amountPaise > refundTarget.payment.refundablePaise) {
      setFormError(
        `Refund cannot exceed remaining refundable balance of ${formatInrPaise(refundTarget.payment.refundablePaise)}.`,
      );
      return;
    }
    if (refundReason.trim().length < 3) {
      setFormError('Provide a reason (at least 3 characters) for this refund.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ deduplicated?: boolean }>(
        `/payments/${refundTarget.payment.id}/refunds`,
        {
          method: 'POST',
          body: {
            amountPaise,
            reason: refundReason.trim(),
            ...(refundRef.trim() ? { referenceNumber: refundRef.trim() } : {}),
            idempotencyKey: refundIdempotencyKey,
          },
        },
      );
      setRefundTarget(null);
      const msg = res.deduplicated
        ? 'Duplicate refund submission ignored — existing refund record returned.'
        : `Refund of ${formatInrPaise(amountPaise)} issued against receipt ${refundTarget.payment.receiptNumber}.`;
      setFeedback(msg);
      pushToast(res.deduplicated ? 'info' : 'success', msg);
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to issue refund.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewInvoiceTotals = (() => {
    let subtotalPaise = 0;
    let taxPaise = 0;
    for (const line of invLines) {
      const amt = toPaise(line.amountRupees) ?? 0;
      const pct = Number(line.taxPercent || '0');
      const bps = Number.isFinite(pct) && pct >= 0 && pct <= 50 ? Math.round(pct * 100) : 0;
      subtotalPaise += amt;
      taxPaise += Math.round((amt * bps) / 10_000);
    }
    return { subtotalPaise, taxPaise, totalPaise: subtotalPaise + taxPaise };
  })();

  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter === 'UNPAID' && inv.outstandingPaise <= 0) return false;
    if (statusFilter === 'OVERDUE' && inv.overdueInstallmentsCount <= 0) return false;
    if (statusFilter === 'SETTLED' && !(inv.outstandingPaise === 0 && inv.totalPaise > 0)) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.learnerName.toLowerCase().includes(q) ||
        inv.learnerCode.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const planDraftSumPaise = draftInstallments.reduce(
    (sum, row) => sum + (toPaise(row.amountRupees) ?? 0),
    0,
  );

  return (
    <div>
      <div className="fg-payments-content">
      <PageHeader
        kicker="Finance"
        title="Payments & Billing"
        subtitle="School training charges separated from government/RTO fees, with custom installments, idempotent offline payments, and immutable refunds."
        actions={
          canRecordOffline ? (
            <div className="fg-row-actions">
              <button
                type="button"
                className="fg-btn"
                onClick={() => setShowGenericReceipt(true)}
              >
                <FileText size={16} aria-hidden="true" />
                <span>Generic receipt</span>
              </button>
              <button type="button" className="fg-btn fg-btn-primary" onClick={openCreateInvoice}>
                <Plus size={16} aria-hidden="true" />
                <span>Create invoice</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section className="fg-summary-strip" aria-label="Billing summary">
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Billed</div>
          <div className="fg-summary-value">
            {summary ? formatInrPaise(summary.billedPaise) : '—'}
          </div>
          <div className="fg-summary-meta">
            {summary ? `${summary.invoiceCount} invoice(s)` : 'Loading…'}
          </div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Net collected</div>
          <div className="fg-summary-value" style={{ color: 'var(--fg-success)' }}>
            {summary ? formatInrPaise(summary.netCollectedPaise) : '—'}
          </div>
          <div className="fg-summary-meta">
            {summary
              ? `Gross ${formatInrPaise(summary.grossCollectedPaise)} · ${summary.paymentCount} payment(s)`
              : 'Loading…'}
          </div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Refunded</div>
          <div className="fg-summary-value">
            {summary ? formatInrPaise(summary.refundedPaise) : '—'}
          </div>
          <div className="fg-summary-meta">Immutable history</div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Outstanding</div>
          <div className="fg-summary-value">
            {summary ? formatInrPaise(summary.outstandingPaise) : '—'}
          </div>
          <div className="fg-summary-meta">Billed minus net collected</div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Overdue</div>
          <div
            className="fg-summary-value"
            style={{
              color: summary && summary.overdueAmountPaise > 0 ? 'var(--fg-danger)' : undefined,
            }}
          >
            {summary ? formatInrPaise(summary.overdueAmountPaise) : '—'}
          </div>
          <div className="fg-summary-meta">
            {summary ? `${summary.overdueInstallmentsCount} installment(s)` : 'Loading…'}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="fg-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <Wallet size={28} className="fg-muted" aria-hidden="true" />
          <h2 className="fg-h3" style={{ marginTop: 12 }}>
            No invoices yet
          </h2>
          <p className="fg-muted" style={{ margin: '6px 0 16px' }}>
            Create an invoice to track school charges, government/RTO fees, installments, and
            offline payments.
          </p>
          {canRecordOffline && (
            <button type="button" className="fg-btn fg-btn-primary" onClick={openCreateInvoice}>
              <Plus size={16} aria-hidden="true" />
              <span>Create first invoice</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="fg-toolbar" style={{ justifyContent: 'space-between' }}>
            <div className="fg-chip-row" role="group" aria-label="Filter invoices">
              {(
                [
                  { id: 'ALL', label: `All (${invoices.length})` },
                  { id: 'UNPAID', label: `Unpaid (${invoices.filter((i) => i.outstandingPaise > 0).length})` },
                  { id: 'OVERDUE', label: `Overdue (${invoices.filter((i) => i.overdueInstallmentsCount > 0).length})` },
                  { id: 'SETTLED', label: `Settled (${invoices.filter((i) => i.outstandingPaise === 0 && i.totalPaise > 0).length})` },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`fg-chip${statusFilter === chip.id ? ' active' : ''}`}
                  aria-pressed={statusFilter === chip.id}
                  onClick={() => setStatusFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <input
              className="fg-input"
              style={{ maxWidth: 260 }}
              placeholder="Search invoice # or learner…"
              aria-label="Search invoices"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {filteredInvoices.length === 0 ? (
            <div className="fg-card" style={{ textAlign: 'center', padding: 28 }}>
              <p className="fg-muted" style={{ margin: 0 }}>
                No invoices match the current filter.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {filteredInvoices.map((inv) => {
            const expanded = Boolean(expandedIds[inv.id]);
            return (
              <section key={inv.id} className="fg-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: 20, borderBottom: expanded ? '1px solid var(--fg-border)' : undefined }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <h2 className="fg-h3" style={{ margin: 0 }}>
                          {inv.invoiceNumber}
                        </h2>
                        <StatusBadge
                          tone={inv.gstPolicyStatus === 'CONFIGURED' ? 'info' : 'warning'}
                          label={
                            inv.gstPolicyStatus === 'CONFIGURED'
                              ? 'GST configured'
                              : 'GST policy pending (OD-06)'
                          }
                        />
                        {inv.overdueInstallmentsCount > 0 && (
                          <StatusBadge
                            tone="danger"
                            label={`${inv.overdueInstallmentsCount} overdue`}
                          />
                        )}
                        {inv.outstandingPaise === 0 && inv.totalPaise > 0 && (
                          <StatusBadge tone="success" label="Settled" />
                        )}
                      </div>
                      <p className="fg-small fg-muted" style={{ margin: '6px 0 0' }}>
                        <Link to={`/learners/${inv.learnerId}`} style={{ fontWeight: 600 }}>
                          {inv.learnerName}
                        </Link>{' '}
                        ({inv.learnerCode}) · Created {formatIstDateTime(inv.createdAt)}
                      </p>
                    </div>

                    <div className="fg-row-actions">
                      {canRecordOffline && (
                        <button
                          type="button"
                          className="fg-btn fg-btn-primary"
                          onClick={() => openRecordPayment(inv)}
                        >
                          <Wallet size={15} aria-hidden="true" />
                          <span>Record payment</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="fg-btn"
                        onClick={() => setReceiptInvoice(inv)}
                      >
                        <Printer size={15} aria-hidden="true" />
                        <span>Receipt</span>
                      </button>
                      {canManageInstallments && inv.installments.length === 0 && (
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => openInstallmentPlan(inv)}
                        >
                          <CalendarClock size={15} aria-hidden="true" />
                          <span>Installment plan</span>
                        </button>
                      )}
                      {canManageInstallments && (
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => openLateFee(inv)}
                        >
                          <span>+ Late fee</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="fg-btn fg-btn-ghost fg-btn-icon"
                        aria-label={expanded ? 'Collapse invoice details' : 'Expand invoice details'}
                        aria-expanded={expanded}
                        onClick={() => toggleExpanded(inv.id)}
                      >
                        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
                      gap: 12,
                      marginTop: 16,
                      paddingTop: 14,
                      borderTop: '1px solid var(--fg-border)',
                    }}
                  >
                    <div>
                      <div className="fg-small fg-muted">School charges</div>
                      <div style={{ fontWeight: 600 }}>{formatInrPaise(inv.schoolSubtotalPaise)}</div>
                    </div>
                    <div>
                      <div className="fg-small fg-muted">Govt / RTO fees</div>
                      <div style={{ fontWeight: 600 }}>{formatInrPaise(inv.govtFeesPaise)}</div>
                    </div>
                    {inv.otherChargesPaise > 0 && (
                      <div>
                        <div className="fg-small fg-muted">Other charges</div>
                        <div style={{ fontWeight: 600 }}>{formatInrPaise(inv.otherChargesPaise)}</div>
                      </div>
                    )}
                    <div>
                      <div className="fg-small fg-muted">Late fees</div>
                      <div style={{ fontWeight: 600 }}>{formatInrPaise(inv.lateFeesPaise)}</div>
                    </div>
                    <div>
                      <div className="fg-small fg-muted">Tax (GST)</div>
                      <div style={{ fontWeight: 600 }}>{formatInrPaise(inv.taxPaise)}</div>
                    </div>
                    <div>
                      <div className="fg-small fg-muted">Total</div>
                      <div style={{ fontWeight: 700 }}>{formatInrPaise(inv.totalPaise)}</div>
                    </div>
                    <div>
                      <div className="fg-small fg-muted">Paid / Refunded</div>
                      <div style={{ fontWeight: 600 }}>
                        {formatInrPaise(inv.paidPaise)}
                        {inv.refundedPaise > 0 ? ` / −${formatInrPaise(inv.refundedPaise)}` : ''}
                      </div>
                    </div>
                    <div>
                      <div className="fg-small fg-muted">Outstanding</div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: inv.outstandingPaise > 0 ? 'var(--fg-warning-text)' : 'var(--fg-success)',
                        }}
                      >
                        {formatInrPaise(inv.outstandingPaise)}
                      </div>
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20, background: 'var(--fg-table-hover)' }}>
                    {/* Line Items */}
                    <div>
                      <h3 className="fg-small" style={{ fontWeight: 700, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Line items
                      </h3>
                      <div className="fg-table-wrap">
                        <table className="fg-table">
                          <thead>
                            <tr>
                              <th>Type</th>
                              <th>Description</th>
                              <th>Base amount</th>
                              <th>GST</th>
                              <th>Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {inv.lines.map((line) => (
                              <tr key={line.id}>
                                <td>
                                  <StatusBadge
                                    tone={
                                      line.lineType === 'GOVT_RTO_FEE'
                                        ? 'info'
                                        : line.lineType === 'MANUAL_LATE_FEE'
                                          ? 'warning'
                                          : line.lineType === 'OTHER_CHARGE'
                                            ? 'info'
                                            : 'neutral'
                                    }
                                    label={lineTypeLabel(line.lineType)}
                                  />
                                </td>
                                <td>{line.description}</td>
                                <td>{formatInrPaise(line.amountPaise)}</td>
                                <td>
                                  {line.taxRateBps > 0
                                    ? `${(line.taxRateBps / 100).toFixed(2)}% (${formatInrPaise(line.taxPaise)})`
                                    : '0%'}
                                </td>
                                <td style={{ fontWeight: 600 }}>{formatInrPaise(line.lineTotalPaise)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Installments */}
                    {inv.installments.length > 0 && (
                      <div>
                        <h3 className="fg-small" style={{ fontWeight: 700, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          Installment schedule
                        </h3>
                        <div className="fg-table-wrap">
                          <table className="fg-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Amount</th>
                                <th>Original due</th>
                                <th>Current due</th>
                                <th>State</th>
                                <th>History &amp; actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {inv.installments.map((inst) => (
                                <tr key={inst.id}>
                                  <td>#{inst.sequenceNo}</td>
                                  <td style={{ fontWeight: 600 }}>{formatInrPaise(inst.amountPaise)}</td>
                                  <td>{inst.originalDueDate}</td>
                                  <td>
                                    <span style={{ fontWeight: inst.currentDueDate !== inst.originalDueDate ? 700 : 400 }}>
                                      {inst.currentDueDate}
                                    </span>
                                  </td>
                                  <td>
                                    <StatusBadge
                                      tone={installmentTone(inst.computedState)}
                                      label={inst.computedState}
                                    />
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                      {canManageInstallments && inst.computedState !== 'PAID' && (
                                        <button
                                          type="button"
                                          className="fg-btn"
                                          style={{ width: 'fit-content', minHeight: 34, padding: '0 10px', fontSize: 12 }}
                                          onClick={() => openExtendDueDate(inv, inst)}
                                        >
                                          <CalendarClock size={13} aria-hidden="true" />
                                          <span>Extend due date</span>
                                        </button>
                                      )}
                                      {inst.extensions.length > 0 && (
                                        <div className="fg-small fg-muted">
                                          {inst.extensions.map((ext) => (
                                            <div key={ext.id}>
                                              {ext.previousDueDate} → {ext.newDueDate}: {ext.reason}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Payments & Refunds */}
                    <div>
                      <h3 className="fg-small" style={{ fontWeight: 700, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Payments &amp; refunds
                      </h3>
                      {inv.payments.length === 0 ? (
                        <div className="fg-small fg-muted">No payments recorded yet.</div>
                      ) : (
                        <div className="fg-table-wrap">
                          <table className="fg-table">
                            <thead>
                              <tr>
                                <th>Receipt</th>
                                <th>Paid at</th>
                                <th>Method / Ref</th>
                                <th>Amount</th>
                                <th>Status &amp; refunds</th>
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {inv.payments.map((payment) => (
                                <tr key={payment.id}>
                                  <td style={{ fontWeight: 600 }}>{payment.receiptNumber}</td>
                                  <td className="fg-small">{formatIstDateTime(payment.paidAt)}</td>
                                  <td className="fg-small">
                                    <div>{payment.method}</div>
                                    {payment.referenceNumber && (
                                      <div className="fg-muted">Ref: {payment.referenceNumber}</div>
                                    )}
                                  </td>
                                  <td style={{ fontWeight: 600 }}>
                                    <div>{formatInrPaise(payment.amountPaise)}</div>
                                    {payment.refundedPaise > 0 && (
                                      <div className="fg-small fg-muted">
                                        Refundable: {formatInrPaise(payment.refundablePaise)}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                      <StatusBadge
                                        tone={paymentTone(payment.computedStatus)}
                                        label={payment.computedStatus.replace(/_/g, ' ')}
                                      />
                                      {payment.refunds.map((rf) => (
                                        <div key={rf.id} className="fg-small fg-muted">
                                          Refund −{formatInrPaise(rf.amountPaise)}: {rf.reason}
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td>
                                    {canRefund && payment.refundablePaise > 0 && (
                                      <button
                                        type="button"
                                        className="fg-btn"
                                        style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                                        onClick={() => openRefund(inv, payment)}
                                      >
                                        <RotateCcw size={13} aria-hidden="true" />
                                        <span>Refund</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
            </div>
          )}
        </>
      )}

      {/* Modal: Create Invoice */}
      {showCreateInvoice && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="inv-modal-title">
          <div className="fg-card fg-modal" style={{ maxWidth: 660 }}>
            <h2 id="inv-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Create invoice
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              Keep school training charges separate from pass-through government/RTO fees. Totals
              and GST are calculated on the server in integer paise.
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleCreateInvoice(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="inv-learner">
                  Learner
                </label>
                <select
                  id="inv-learner"
                  className="fg-select"
                  value={invLearnerId}
                  onChange={(e) => setInvLearnerId(e.target.value)}
                  required
                >
                  <option value="">Select a learner…</option>
                  {learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullName} ({l.learnerCode})
                    </option>
                  ))}
                </select>
              </div>

              {invEnrolments.length > 0 && (
                <div className="fg-field">
                  <label className="fg-label" htmlFor="inv-enrolment">
                    Enrolment (optional)
                  </label>
                  <select
                    id="inv-enrolment"
                    className="fg-select"
                    value={invEnrolmentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setInvEnrolmentId(nextId);
                      const plan = invEnrolments.find((item) => item.id === nextId);
                      if (plan) {
                        setInvLines((prev) => applyPlanPriceToLines(prev, plan));
                      }
                    }}
                  >
                    <option value="">None / General invoice</option>
                    {invEnrolments.map((enr) => (
                      <option key={enr.id} value={enr.id}>
                        {enr.label}
                      </option>
                    ))}
                  </select>
                  {invEnrolmentId && (
                    <span className="fg-small fg-muted">
                      School charge is auto-filled from this enrolment’s locked course price snapshot.
                    </span>
                  )}
                </div>
              )}

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="fg-label">Line items</span>
                  <button
                    type="button"
                    className="fg-btn"
                    style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                    onClick={() =>
                      setInvLines((prev) => [
                        ...prev,
                        { lineType: 'GOVT_RTO_FEE', description: 'RTO licence application fee', amountRupees: '', taxPercent: '0' },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Add line</span>
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {invLines.map((line, idx) => (
                    <div key={idx} className="fg-line-item-row">
                      <select
                        className="fg-select"
                        aria-label={`Line ${idx + 1} type`}
                        value={line.lineType}
                        onChange={(e) =>
                          setInvLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    lineType: e.target.value as
                                      | 'SCHOOL_CHARGE'
                                      | 'GOVT_RTO_FEE'
                                      | 'OTHER_CHARGE',
                                  }
                                : row,
                            ),
                          )
                        }
                      >
                        <option value="SCHOOL_CHARGE">School charge</option>
                        <option value="GOVT_RTO_FEE">Govt / RTO fee</option>
                        <option value="OTHER_CHARGE">Other charge</option>
                      </select>
                      <input
                        className="fg-input"
                        aria-label={`Line ${idx + 1} description`}
                        placeholder="Description"
                        value={line.description}
                        onChange={(e) =>
                          setInvLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row)),
                          )
                        }
                        required
                      />
                      <input
                        className="fg-input"
                        type="number"
                        step="0.01"
                        min="0.01"
                        aria-label={`Line ${idx + 1} amount in rupees`}
                        placeholder="₹ Amount"
                        value={line.amountRupees}
                        onChange={(e) =>
                          setInvLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, amountRupees: e.target.value } : row)),
                          )
                        }
                        required
                      />
                      <input
                        className="fg-input"
                        type="number"
                        step="0.01"
                        min="0"
                        max="50"
                        aria-label={`Line ${idx + 1} GST percent`}
                        placeholder="GST %"
                        value={line.taxPercent}
                        onChange={(e) =>
                          setInvLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, taxPercent: e.target.value } : row)),
                          )
                        }
                      />
                      <button
                        type="button"
                        className="fg-btn fg-btn-ghost fg-btn-icon"
                        aria-label={`Remove line ${idx + 1}`}
                        disabled={invLines.length === 1}
                        onClick={() => setInvLines((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="fg-small fg-muted" style={{ margin: '6px 0 0' }}>
                  GST defaults to 0% (Policy pending — OD-06). Only configure GST once confirmed by
                  your accountant.
                </p>
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="inv-notes">
                  Notes (optional)
                </label>
                <input
                  id="inv-notes"
                  className="fg-input"
                  value={invNotes}
                  onChange={(e) => setInvNotes(e.target.value)}
                  maxLength={500}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 14px',
                  borderRadius: 'var(--fg-radius)',
                  background: 'var(--fg-table-head)',
                  border: '1px solid var(--fg-border)',
                }}
              >
                <div className="fg-small fg-muted">
                  Subtotal {formatInrPaise(previewInvoiceTotals.subtotalPaise)} + Tax{' '}
                  {formatInrPaise(previewInvoiceTotals.taxPaise)}
                </div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {formatInrPaise(previewInvoiceTotals.totalPaise)}
                </div>
              </div>

              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setShowCreateInvoice(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating…' : 'Create invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Offline Payment */}
      {payTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pay-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="pay-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Record offline payment
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {payTarget.invoiceNumber} · {payTarget.learnerName} · Outstanding:{' '}
              <strong>{formatInrPaise(payTarget.outstandingPaise)}</strong>
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleRecordPayment(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="pay-amount">
                  Amount (₹)
                </label>
                <input
                  id="pay-amount"
                  className="fg-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  required
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="pay-method">
                  Payment method
                </label>
                <select
                  id="pay-method"
                  className="fg-select"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="pay-ref">
                  Reference number (optional)
                </label>
                <input
                  id="pay-ref"
                  className="fg-input"
                  placeholder="UPI UTR / POS slip / Cheque ref"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  maxLength={120}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="pay-notes">
                  Notes (optional)
                </label>
                <input
                  id="pay-notes"
                  className="fg-input"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  maxLength={400}
                />
              </div>
              <div className="fg-small fg-muted">
                Idempotency protection active ({payIdempotencyKey.slice(0, 8)}…) — duplicate
                submissions are safely ignored.
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setPayTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Recording…' : 'Record payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Custom Installment Plan */}
      {planTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="plan-modal-title">
          <div className="fg-card fg-modal" style={{ maxWidth: 560 }}>
            <h2 id="plan-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Configure installment schedule
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {planTarget.invoiceNumber} · Total must equal{' '}
              <strong>{formatInrPaise(planTarget.totalPaise)}</strong>
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleSaveInstallmentPlan(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {draftInstallments.map((row, idx) => (
                <div key={idx} className="fg-inst-row">
                  <span className="fg-small fg-muted">#{idx + 1}</span>
                  <input
                    className="fg-input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    aria-label={`Installment ${idx + 1} amount in rupees`}
                    placeholder="₹ Amount"
                    value={row.amountRupees}
                    onChange={(e) =>
                      setDraftInstallments((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, amountRupees: e.target.value } : r)),
                      )
                    }
                    required
                  />
                  <input
                    className="fg-input"
                    type="date"
                    aria-label={`Installment ${idx + 1} due date`}
                    value={row.dueDate}
                    onChange={(e) =>
                      setDraftInstallments((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r)),
                      )
                    }
                    required
                  />
                  <button
                    type="button"
                    className="fg-btn fg-btn-ghost fg-btn-icon"
                    aria-label={`Remove installment ${idx + 1}`}
                    disabled={draftInstallments.length === 1}
                    onClick={() => setDraftInstallments((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="fg-btn"
                  style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                  onClick={() =>
                    setDraftInstallments((prev) => [
                      ...prev,
                      {
                        amountRupees: paiseToRupeesInput(Math.max(0, planTarget.totalPaise - planDraftSumPaise)),
                        dueDate: todayIstIso(),
                      },
                    ])
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Add installment</span>
                </button>
              </div>
              <div
                className="fg-small"
                style={{
                  color: planDraftSumPaise === planTarget.totalPaise ? 'var(--fg-success)' : 'var(--fg-warning-text)',
                  fontWeight: 600,
                }}
              >
                Scheduled: {formatInrPaise(planDraftSumPaise)} / {formatInrPaise(planTarget.totalPaise)}
                {planDraftSumPaise !== planTarget.totalPaise
                  ? ` (diff: ${formatInrPaise(Math.abs(planTarget.totalPaise - planDraftSumPaise))})`
                  : ' ✓ Exact match'}
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setPlanTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Save schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Extend Due Date */}
      {extendTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ext-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="ext-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Extend installment due date
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              Installment #{extendTarget.inst.sequenceNo} ({extendTarget.invoice.invoiceNumber}) ·
              Original due date <strong>{extendTarget.inst.originalDueDate}</strong> is permanently
              preserved.
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleExtendDueDate(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ext-date">
                  New due date
                </label>
                <input
                  id="ext-date"
                  className="fg-input"
                  type="date"
                  value={extendDate}
                  onChange={(e) => setExtendDate(e.target.value)}
                  required
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ext-reason">
                  Reason (required)
                </label>
                <input
                  id="ext-reason"
                  className="fg-input"
                  placeholder="e.g., Approved medical/exam extension"
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  required
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setExtendTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Updating…' : 'Extend due date'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manual Late Fee */}
      {lateFeeTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="late-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="late-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Add manual late fee
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {lateFeeTarget.invoiceNumber} · Late fees are never applied automatically and require
              an Admin reason.
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleAddLateFee(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="late-amount">
                  Late fee amount (₹)
                </label>
                <input
                  id="late-amount"
                  className="fg-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={lateFeeRupees}
                  onChange={(e) => setLateFeeRupees(e.target.value)}
                  required
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="late-reason">
                  Reason (required)
                </label>
                <input
                  id="late-reason"
                  className="fg-input"
                  placeholder="e.g., Overdue installment #2 after grace period"
                  value={lateFeeReason}
                  onChange={(e) => setLateFeeReason(e.target.value)}
                  required
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setLateFeeTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Adding…' : 'Apply late fee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Issue Refund */}
      {refundTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ref-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="ref-modal-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Issue refund
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              Linked to receipt <strong>{refundTarget.payment.receiptNumber}</strong> (paid{' '}
              {formatInrPaise(refundTarget.payment.amountPaise)}, refundable cap{' '}
              <strong>{formatInrPaise(refundTarget.payment.refundablePaise)}</strong>).
            </p>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleIssueRefund(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ref-amount">
                  Refund amount (₹)
                </label>
                <input
                  id="ref-amount"
                  className="fg-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={paiseToRupeesInput(refundTarget.payment.refundablePaise)}
                  value={refundRupees}
                  onChange={(e) => setRefundRupees(e.target.value)}
                  required
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ref-reason">
                  Reason (required)
                </label>
                <input
                  id="ref-reason"
                  className="fg-input"
                  placeholder="e.g., Course cancellation / overpayment adjustment"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ref-num">
                  Refund reference (optional)
                </label>
                <input
                  id="ref-num"
                  className="fg-input"
                  placeholder="Bank / UPI reversal reference"
                  value={refundRef}
                  onChange={(e) => setRefundRef(e.target.value)}
                />
              </div>
              <div className="fg-small fg-muted">
                Immutable refund record; original payment history is never overwritten.
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setRefundTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Issuing…' : 'Confirm refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Printable Receipt */}
      {receiptInvoice && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rcp-modal-title">
          <div className="fg-card fg-modal" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
              <div>
                <div className="fg-small fg-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                  FirstGear Driving School · Statement &amp; Receipt
                </div>
                <h2 id="rcp-modal-title" className="fg-h2" style={{ margin: '4px 0 0' }}>
                  {receiptInvoice.invoiceNumber}
                </h2>
              </div>
              <StatusBadge
                tone={receiptInvoice.gstPolicyStatus === 'CONFIGURED' ? 'info' : 'warning'}
                label={receiptInvoice.gstPolicyStatus === 'CONFIGURED' ? 'GST configured' : 'GST policy pending'}
              />
            </div>

            <div style={{ padding: '12px 0', borderTop: '1px solid var(--fg-border)', borderBottom: '1px solid var(--fg-border)', marginBottom: 16 }}>
              <div><strong>Learner:</strong> {receiptInvoice.learnerName} ({receiptInvoice.learnerCode})</div>
              <div className="fg-small fg-muted">Issued: {formatIstDateTime(receiptInvoice.createdAt)}</div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div className="fg-small" style={{ fontWeight: 700, marginBottom: 6 }}>Charges Breakdown</div>
              <table className="fg-table">
                <tbody>
                  <tr>
                    <td>School training charges</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(receiptInvoice.schoolSubtotalPaise)}</td>
                  </tr>
                  <tr>
                    <td>Government / RTO pass-through fees</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(receiptInvoice.govtFeesPaise)}</td>
                  </tr>
                  {receiptInvoice.otherChargesPaise > 0 && (
                    <tr>
                      <td>Other charges</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(receiptInvoice.otherChargesPaise)}</td>
                    </tr>
                  )}
                  {receiptInvoice.lateFeesPaise > 0 && (
                    <tr>
                      <td>Manual late fees</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(receiptInvoice.lateFeesPaise)}</td>
                    </tr>
                  )}
                  <tr>
                    <td>GST / Tax</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(receiptInvoice.taxPaise)}</td>
                  </tr>
                  <tr>
                    <td><strong>Invoice Total</strong></td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatInrPaise(receiptInvoice.totalPaise)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {receiptInvoice.payments.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div className="fg-small" style={{ fontWeight: 700, marginBottom: 6 }}>Payments &amp; Linked Refunds</div>
                <table className="fg-table">
                  <tbody>
                    {receiptInvoice.payments.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.receiptNumber}</strong> ({p.method})
                          <div className="fg-small fg-muted">{formatIstDateTime(p.paidAt)}</div>
                          {p.refunds.map((r) => (
                            <div key={r.id} className="fg-small" style={{ color: 'var(--fg-danger)' }}>
                              Refund −{formatInrPaise(r.amountPaise)} ({r.reason})
                            </div>
                          ))}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatInrPaise(p.amountPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--fg-table-head)', borderRadius: 'var(--fg-radius)', marginBottom: 16 }}>
              <div>
                <div className="fg-small fg-muted">Net collected</div>
                <div style={{ fontWeight: 700, color: 'var(--fg-success)' }}>{formatInrPaise(receiptInvoice.netCollectedPaise)}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="fg-small fg-muted">Balance outstanding</div>
                <div style={{ fontWeight: 700 }}>{formatInrPaise(receiptInvoice.outstandingPaise)}</div>
              </div>
            </div>

            <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="fg-btn" onClick={() => window.print()}>
                <Printer size={15} aria-hidden="true" />
                <span>Print</span>
              </button>
              <button type="button" className="fg-btn fg-btn-primary" onClick={() => setReceiptInvoice(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {showGenericReceipt && (
        <GenericReceiptModal onClose={() => setShowGenericReceipt(false)} />
      )}
    </div>
  );
}
