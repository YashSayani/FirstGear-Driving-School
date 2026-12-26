import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  COMPENSATION_MODELS,
  PERMISSIONS,
  type CompensationModel,
  type InstructorCompRecordDTO,
  type InstructorCompRuleDTO,
  type InstructorDTO,
} from '@firstgear/shared';
import { AlertCircle, Banknote, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatInrPaise, todayIstIso } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

export function CompensationPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.COMPENSATION_READ);
  const canManage = hasPermission(PERMISSIONS.COMPENSATION_MANAGE);

  const [rules, setRules] = useState<InstructorCompRuleDTO[]>([]);
  const [records, setRecords] = useState<InstructorCompRecordDTO[]>([]);
  const [instructors, setInstructors] = useState<InstructorDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showRuleModal, setShowRuleModal] = useState(false);
  const [instId, setInstId] = useState('');
  const [model, setModel] = useState<CompensationModel>('PER_LESSON');
  const [rateRupees, setRateRupees] = useState('0');
  const [ruleNotes, setRuleNotes] = useState('');

  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [periodStart, setPeriodStart] = useState(() => `${todayIstIso().slice(0, 8)}01`);
  const [periodEnd, setPeriodEnd] = useState(() => todayIstIso());
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        data: { rules: InstructorCompRuleDTO[]; records: InstructorCompRecordDTO[] };
      }>('/compensation/summary');
      setRules(res.data.rules);
      setRecords(res.data.records);
      if (canManage) {
        const instRes = await apiRequest<{ data: InstructorDTO[] }>('/instructors');
        setInstructors(instRes.data);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load compensation.');
    } finally {
      setLoading(false);
    }
  }, [canRead, canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!canRead) return <ForbiddenPage />;

  const handleSaveRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!instId) return;
    setSubmitting(true);
    setError(null);
    try {
      const paise = Math.max(0, Math.round(Number(rateRupees || '0') * 100));
      await apiRequest(`/compensation/rules/${instId}`, {
        method: 'PUT',
        body: {
          model,
          ratePaise: paise,
          policyStatus: paise > 0 ? 'CONFIGURED' : 'POLICY_PENDING',
          ...(ruleNotes.trim() ? { notes: ruleNotes.trim() } : {}),
        },
      });
      setShowRuleModal(false);
      setFeedback('Compensation rule updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save rule.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneratePeriod = async (e: FormEvent) => {
    e.preventDefault();
    if (!instId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest('/compensation/periods', {
        method: 'POST',
        body: { instructorId: instId, periodStart, periodEnd },
      });
      setShowPeriodModal(false);
      setFeedback('Draft compensation statement generated from COMPLETED lessons only.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to generate period.');
    } finally {
      setSubmitting(false);
    }
  };

  const approvePeriod = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/compensation/periods/${id}`, {
        method: 'PATCH',
        body: { status: 'APPROVED' },
      });
      setFeedback('Compensation statement approved.');
      pushToast('success', 'Compensation statement approved.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to approve statement.');
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Staff"
        title="Instructor Compensation"
        subtitle="Calculated strictly from COMPLETED lessons — never scheduled lessons (FR-COMP-04). Rates remain Policy Pending until confirmed (OD-07)."
        actions={
          canManage ? (
            <div className="fg-row-actions">
              <button type="button" className="fg-btn" onClick={() => setShowRuleModal(true)}>
                Configure rate
              </button>
              <button type="button" className="fg-btn fg-btn-primary" onClick={() => setShowPeriodModal(true)}>
                <Plus size={16} aria-hidden="true" />
                <span>Generate period</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {feedback && <div className="fg-alert fg-alert-success" role="status">{feedback}</div>}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="fg-card" style={{ marginBottom: 24 }}>
        <h2 className="fg-h3" style={{ marginBottom: 12 }}>Configured Rules</h2>
        {rules.length === 0 ? (
          <p className="fg-small fg-muted">No compensation rules configured yet.</p>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Instructor</th>
                  <th>Model</th>
                  <th>Rate</th>
                  <th>Policy</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.instructorName}</td>
                    <td>{r.model.replace(/_/g, ' ')}</td>
                    <td>{formatInrPaise(r.ratePaise)}</td>
                    <td>
                      <StatusBadge
                        tone={r.policyStatus === 'CONFIGURED' ? 'info' : 'warning'}
                        label={r.policyStatus === 'CONFIGURED' ? 'Configured' : 'Policy pending (OD-07)'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="fg-card">
        <h2 className="fg-h3" style={{ marginBottom: 12 }}>Compensation Statements</h2>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} role="status" aria-live="polite">
            <div className="fg-skeleton" style={{ width: '40%' }} />
            <div className="fg-skeleton" />
          </div>
        ) : records.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 28 }}>
            <Banknote size={24} className="fg-muted" aria-hidden="true" />
            <p className="fg-muted" style={{ marginTop: 8 }}>No compensation periods generated yet.</p>
          </div>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Instructor</th>
                  <th>Period</th>
                  <th>Completed Lessons</th>
                  <th>Minutes</th>
                  <th>Total Payable</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td style={{ fontWeight: 600 }}>{rec.instructorName}</td>
                    <td className="fg-small">{rec.periodStart} → {rec.periodEnd}</td>
                    <td>{rec.approvedLessonsCount}</td>
                    <td>{rec.approvedMinutes} min</td>
                    <td style={{ fontWeight: 700 }}>{formatInrPaise(rec.totalPayablePaise)}</td>
                    <td>
                      <StatusBadge
                        tone={rec.status === 'APPROVED' || rec.status === 'PAID' ? 'success' : 'warning'}
                        label={rec.status}
                      />
                    </td>
                    <td>
                      {canManage && rec.status === 'DRAFT' && (
                        <button type="button" className="fg-btn" onClick={() => void approvePeriod(rec.id)}>
                          Approve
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

      {showRuleModal && (
        <Modal
          title="Configure Compensation Rule"
          onClose={() => setShowRuleModal(false)}
          ariaLabelledBy="rule-modal-title"
        >
            <form onSubmit={(e) => void handleSaveRule(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <select className="fg-select" aria-label="Instructor" value={instId} onChange={(e) => setInstId(e.target.value)} required>
                <option value="">Select instructor…</option>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
              </select>
              <select className="fg-select" aria-label="Compensation model" value={model} onChange={(e) => setModel(e.target.value as CompensationModel)}>
                {COMPENSATION_MODELS.map((m) => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
              </select>
              <input className="fg-input" aria-label="Rate in rupees" type="number" step="0.01" min="0" placeholder="Rate in ₹" value={rateRupees} onChange={(e) => setRateRupees(e.target.value)} required />
              <input className="fg-input" aria-label="Notes" placeholder="Notes (optional)" value={ruleNotes} onChange={(e) => setRuleNotes(e.target.value)} />
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setShowRuleModal(false)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>Save rule</button>
              </div>
            </form>
        </Modal>
      )}

      {showPeriodModal && (
        <Modal
          title="Generate Compensation Period"
          onClose={() => setShowPeriodModal(false)}
          ariaLabelledBy="per-modal-title"
        >
            <form onSubmit={(e) => void handleGeneratePeriod(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <select className="fg-select" aria-label="Instructor" value={instId} onChange={(e) => setInstId(e.target.value)} required>
                <option value="">Select instructor…</option>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
              </select>
              <input type="date" aria-label="Period start date" className="fg-input" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
              <input type="date" aria-label="Period end date" className="fg-input" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setShowPeriodModal(false)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>Generate draft</button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
