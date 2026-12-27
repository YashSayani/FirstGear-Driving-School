import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  FORM_ASSISTANCE_STATUSES,
  LICENCE_STATUSES,
  PERMISSIONS,
  ROLES,
  TEST_RESULTS,
  type FormAssistanceStatus,
  type LicenceStatus,
  type RtoCaseDTO,
  type TestResult,
  type VehicleDTO,
} from '@firstgear/shared';
import { AlertCircle, Calendar, FileBadge, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, todayIstIso } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

export function RtoPage() {
  const { session, hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.LEARNER_READ);
  const canManage = hasPermission(PERMISSIONS.ADMISSION_MANAGE);
  const isLearnerOnly =
    Boolean(session?.user.roles.includes(ROLES.LEARNER)) && !canManage;

  const [cases, setCases] = useState<RtoCaseDTO[]>([]);
  const [eligibleLearners, setEligibleLearners] = useState<
    Array<{ id: string; fullName: string; learnerCode: string }>
  >([]);
  const [learnerEligible, setLearnerEligible] = useState<boolean>(true);
  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showCaseModal, setShowCaseModal] = useState(false);
  const [learnerId, setLearnerId] = useState('');
  const [licenceStatus, setLicenceStatus] = useState<LicenceStatus>('NOT_APPLIED');
  const [llNumber, setLlNumber] = useState('');
  const [applicationDate, setApplicationDate] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [formAssistance, setFormAssistance] = useState<FormAssistanceStatus>('NOT_STARTED');
  const [docsCollected, setDocsCollected] = useState(false);
  const [notes, setNotes] = useState('');

  const [apptTarget, setApptTarget] = useState<RtoCaseDTO | null>(null);
  const [apptDate, setApptDate] = useState('');
  const [apptTime, setApptTime] = useState('10:00');
  const [apptVehicleId, setApptVehicleId] = useState('');
  const [apptNotes, setApptNotes] = useState('');

  const [resultTarget, setResultTarget] = useState<{ appointmentId: string; current: TestResult } | null>(null);
  const [nextResult, setNextResult] = useState<TestResult>('PASSED');
  const [feedbackReq, setFeedbackReq] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: RtoCaseDTO[] }>('/rto/cases');
      setCases(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load RTO cases.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (canManage) {
      void apiRequest<{ data: Array<{ id: string; fullName: string; learnerCode: string }> }>(
        '/rto/eligible-learners',
      )
        .then((r) => setEligibleLearners(r.data))
        .catch(() => setEligibleLearners([]));
      void apiRequest<{ data: VehicleDTO[] }>('/vehicles')
        .then((r) => setVehicles(r.data))
        .catch(() => setVehicles([]));
      return;
    }
    if (isLearnerOnly) {
      void apiRequest<{ data: { eligible: boolean } }>('/rto/eligibility')
        .then((r) => setLearnerEligible(r.data.eligible))
        .catch(() => setLearnerEligible(true));
    }
  }, [canManage, isLearnerOnly]);

  if (!canRead) return <ForbiddenPage />;

  const handleSaveCase = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!learnerId) {
      setFormError('Select a learner.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/rto/cases', {
        method: 'POST',
        body: {
          learnerId,
          licenceStatus,
          ...(llNumber.trim() ? { llNumber: llNumber.trim() } : {}),
          ...(applicationDate ? { applicationDate } : {}),
          ...(issueDate ? { issueDate } : {}),
          ...(expiryDate ? { expiryDate } : {}),
          formAssistanceStatus: formAssistance,
          docsCollected,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      setShowCaseModal(false);
      setFeedback('RTO case saved.');
      pushToast('success', 'RTO case saved.');
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save RTO case.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleTest = async (e: FormEvent) => {
    e.preventDefault();
    if (!apptTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/rto/cases/${apptTarget.id}/appointments`, {
        method: 'POST',
        body: {
          appointmentDate: apptDate,
          ...(apptTime ? { appointmentTime: apptTime } : {}),
          ...(apptVehicleId ? { vehicleId: apptVehicleId } : {}),
          ...(apptNotes.trim() ? { notes: apptNotes.trim() } : {}),
        },
      });
      setApptTarget(null);
      setFeedback('RTO test appointment scheduled.');
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to schedule test.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateResult = async (e: FormEvent) => {
    e.preventDefault();
    if (!resultTarget) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await apiRequest(`/rto/appointments/${resultTarget.appointmentId}`, {
        method: 'PATCH',
        body: {
          result: nextResult,
          feedbackRequested: feedbackReq,
        },
      });
      setResultTarget(null);
      setFeedback(`Test result updated to ${nextResult}.`);
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to update test result.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Licence Journey"
        title="RTO & Learner Licence"
        subtitle="Manual licence tracking using official document expiry dates as source of truth (OD-14). The 30-day eligibility date is a reminder only."
        actions={
          canManage ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => {
                setFormError(null);
                setLearnerId('');
                setLicenceStatus('NOT_APPLIED');
                setLlNumber('');
                setApplicationDate('');
                setIssueDate('');
                setExpiryDate('');
                setFormAssistance('NOT_STARTED');
                setDocsCollected(false);
                setNotes('');
                setShowCaseModal(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add / update case</span>
            </button>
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

      {loading ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : isLearnerOnly && !learnerEligible && cases.length === 0 ? (
        <div className="fg-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <FileBadge size={28} className="fg-muted" aria-hidden="true" />
          <h2 className="fg-h3" style={{ marginTop: 12 }}>Licence plan required</h2>
          <p className="fg-muted" style={{ margin: '6px 0 16px' }}>
            RTO &amp; Learner Licence tracking is only available for learners enrolled in a licence
            plan (such as Car + Licence). Contact the front desk to upgrade your plan.
          </p>
          <Link to="/courses" className="fg-btn fg-btn-primary">View courses</Link>
        </div>
      ) : cases.length === 0 ? (
        <div className="fg-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <FileBadge size={28} className="fg-muted" aria-hidden="true" />
          <h2 className="fg-h3" style={{ marginTop: 12 }}>No RTO cases yet</h2>
          <p className="fg-muted" style={{ margin: '6px 0 0' }}>
            Track learner licence application, issue/expiry dates, test bookings, and outcomes.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {cases.map((c) => (
            <section key={c.id} className="fg-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 className="fg-h3" style={{ margin: 0 }}>
                      <Link to={`/learners/${c.learnerId}`}>{c.learnerName}</Link>
                    </h2>
                    <span className="fg-small fg-muted">({c.learnerCode})</span>
                    <StatusBadge
                      tone={c.licenceStatus === 'ISSUED' ? 'success' : c.licenceStatus === 'EXPIRED' ? 'danger' : 'info'}
                      label={c.licenceStatus.replace(/_/g, ' ')}
                    />
                    {c.expiryWarning === 'EXPIRED' && <StatusBadge tone="danger" label="LL expired" />}
                    {c.expiryWarning === 'EXPIRING_SOON' && <StatusBadge tone="warning" label="Expiring ≤ 30d" />}
                  </div>
                  <div className="fg-small fg-muted" style={{ marginTop: 6 }}>
                    LL #: {c.llNumber || '—'} · Docs: {c.docsCollected ? 'Collected' : 'Pending'} · Form assistance:{' '}
                    {c.formAssistanceStatus.replace(/_/g, ' ')}
                  </div>
                  <div className="fg-small fg-muted" style={{ marginTop: 4 }}>
                    Applied: {c.applicationDate || '—'} · Issued: {c.issueDate || '—'} · Official expiry:{' '}
                    <strong>{c.expiryDate || '—'}</strong> · Earliest test reminder (+30d):{' '}
                    <strong>{c.earliestTestEligibleDate || '—'}</strong>
                  </div>
                </div>
                {canManage && (
                  <div className="fg-row-actions">
                    <button
                      type="button"
                      className="fg-btn"
                      onClick={() => {
                        setFormError(null);
                        setApptTarget(c);
                        setApptDate(c.earliestTestEligibleDate ?? todayIstIso());
                        setApptTime('10:00');
                        setApptVehicleId('');
                        setApptNotes('');
                      }}
                    >
                      <Calendar size={15} aria-hidden="true" />
                      <span>Schedule test</span>
                    </button>
                  </div>
                )}
              </div>

              {c.appointments.length > 0 && (
                <div className="fg-table-wrap" style={{ marginTop: 14 }}>
                  <table className="fg-table">
                    <thead>
                      <tr>
                        <th>Attempt</th>
                        <th>Date / Time</th>
                        <th>Test Vehicle</th>
                        <th>Result</th>
                        <th>Feedback</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.appointments.map((a) => (
                        <tr key={a.id}>
                          <td>#{a.attemptNumber}</td>
                          <td>
                            {a.appointmentDate} {a.appointmentTime ? `· ${a.appointmentTime}` : ''}
                          </td>
                          <td>{a.vehicleRegNo ?? 'Not assigned'}</td>
                          <td>
                            <StatusBadge
                              tone={
                                a.result === 'PASSED'
                                  ? 'success'
                                  : a.result === 'FAILED'
                                    ? 'danger'
                                    : a.result === 'SCHEDULED'
                                      ? 'info'
                                      : 'neutral'
                              }
                              label={a.result.replace(/_/g, ' ')}
                            />
                          </td>
                          <td>{a.feedbackRequested ? 'Requested' : '—'}</td>
                          <td>
                            {canManage && (
                              <button
                                type="button"
                                className="fg-btn"
                                style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                                onClick={() => {
                                  setFormError(null);
                                  setResultTarget({ appointmentId: a.id, current: a.result });
                                  setNextResult(a.result);
                                  setFeedbackReq(a.feedbackRequested);
                                }}
                              >
                                Update result
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {showCaseModal && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rto-modal-title">
          <div className="fg-card fg-modal" style={{ maxWidth: 560 }}>
            <h2 id="rto-modal-title" className="fg-h2" style={{ marginBottom: 12 }}>RTO / Learner Licence Case</h2>
            {formError && <div className="fg-alert fg-alert-error" role="alert">{formError}</div>}
            <form onSubmit={(e) => void handleSaveCase(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="rto-learner">
                  Learner (licence plan only)
                </label>
                <select id="rto-learner" className="fg-select" value={learnerId} onChange={(e) => setLearnerId(e.target.value)} required>
                  <option value="">
                    {eligibleLearners.length === 0
                      ? 'No learners enrolled in a licence plan'
                      : 'Select eligible learner…'}
                  </option>
                  {eligibleLearners.map((l) => (
                    <option key={l.id} value={l.id}>{l.fullName} ({l.learnerCode})</option>
                  ))}
                </select>
                {eligibleLearners.length === 0 && (
                  <span className="fg-small fg-muted">
                    Only learners enrolled in a course with licence assistance (e.g., Car + Licence) appear here.
                  </span>
                )}
              </div>
              <div className="fg-form-grid-2">
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-status">Licence status</label>
                  <select id="rto-status" className="fg-select" value={licenceStatus} onChange={(e) => setLicenceStatus(e.target.value as LicenceStatus)}>
                    {LICENCE_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-ll">LL Number</label>
                  <input id="rto-ll" className="fg-input" value={llNumber} onChange={(e) => setLlNumber(e.target.value)} />
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-app">Application date</label>
                  <input id="rto-app" type="date" className="fg-input" value={applicationDate} onChange={(e) => setApplicationDate(e.target.value)} />
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-issue">Issue date</label>
                  <input id="rto-issue" type="date" className="fg-input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-exp">Official expiry date</label>
                  <input id="rto-exp" type="date" className="fg-input" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rto-form">Form assistance</label>
                  <select id="rto-form" className="fg-select" value={formAssistance} onChange={(e) => setFormAssistance(e.target.value as FormAssistanceStatus)}>
                    {FORM_ASSISTANCE_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={docsCollected} onChange={(e) => setDocsCollected(e.target.checked)} />
                <span className="fg-small">Required documents collected</span>
              </label>
              <div className="fg-field">
                <label className="fg-label" htmlFor="rto-notes">Notes</label>
                <input id="rto-notes" className="fg-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setShowCaseModal(false)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>{submitting ? 'Saving…' : 'Save case'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {apptTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="appt-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="appt-modal-title" className="fg-h2" style={{ marginBottom: 8 }}>Schedule RTO Test</h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 12px' }}>{apptTarget.learnerName}</p>
            {formError && <div className="fg-alert fg-alert-error" role="alert">{formError}</div>}
            <form onSubmit={(e) => void handleScheduleTest(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="appt-date">Test date</label>
                <input id="appt-date" type="date" className="fg-input" value={apptDate} onChange={(e) => setApptDate(e.target.value)} required />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="appt-time">Time (optional)</label>
                <input id="appt-time" type="time" className="fg-input" value={apptTime} onChange={(e) => setApptTime(e.target.value)} />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="appt-veh">School test vehicle (optional)</label>
                <select id="appt-veh" className="fg-select" value={apptVehicleId} onChange={(e) => setApptVehicleId(e.target.value)}>
                  <option value="">None / Learner vehicle</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.registrationNumber} — {v.makeModel}</option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="appt-notes">Notes</label>
                <input id="appt-notes" className="fg-input" value={apptNotes} onChange={(e) => setApptNotes(e.target.value)} />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setApptTarget(null)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resultTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="res-modal-title">
          <div className="fg-card fg-modal">
            <h2 id="res-modal-title" className="fg-h2" style={{ marginBottom: 12 }}>Update Test Result</h2>
            {formError && <div className="fg-alert fg-alert-error" role="alert">{formError}</div>}
            <form onSubmit={(e) => void handleUpdateResult(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="res-val">Result</label>
                <select id="res-val" className="fg-select" value={nextResult} onChange={(e) => setNextResult(e.target.value as TestResult)}>
                  {TEST_RESULTS.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={feedbackReq} onChange={(e) => setFeedbackReq(e.target.checked)} />
                <span className="fg-small">Request learner feedback / review (on Pass)</span>
              </label>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="fg-btn" onClick={() => setResultTarget(null)}>Cancel</button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>Save result</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
