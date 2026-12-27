import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  PERMISSIONS,
  type CourseDTO,
  type EnquiryDTO,
  type EnquirySource,
  type EnquiryStatus,
  type PaginatedResponse,
} from '@firstgear/shared';
import { AlertCircle, AlertTriangle, Plus, Search } from 'lucide-react';
import {
  ApiClientError,
  apiRequest,
  formatInrPaise,
  formatIstDateLabel,
  todayIstIso,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

interface DuplicateHit {
  id: string;
  fullName: string;
  phone: string;
  status: string;
}

export function EnquiriesPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const canRead = hasPermission(PERMISSIONS.ENQUIRY_READ);
  const canManage = hasPermission(PERMISSIONS.ENQUIRY_MANAGE);
  const canConvert = canManage && hasPermission(PERMISSIONS.LEARNER_CREATE);

  const [enquiries, setEnquiries] = useState<EnquiryDTO[]>([]);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Follow-up logger modal
  const [followupTarget, setFollowupTarget] = useState<EnquiryDTO | null>(null);
  const [fuOutcome, setFuOutcome] = useState('');
  const [fuNextStatus, setFuNextStatus] = useState<'CONTACTED' | 'TRIAL_REQUESTED' | 'TRIAL_SCHEDULED' | 'LOST'>('CONTACTED');
  const [fuNextDate, setFuNextDate] = useState(() => todayIstIso());
  const [fuNotes, setFuNotes] = useState('');
  const [fuBusy, setFuBusy] = useState(false);

  // Create enquiry state + live duplicate detection
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<EnquirySource>('CALL');
  const [interestedCourseId, setInterestedCourseId] = useState('');
  const [pickupRequired, setPickupRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');
  const [duplicates, setDuplicates] = useState<DuplicateHit[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Convert modal
  const [convertTarget, setConvertTarget] = useState<EnquiryDTO | null>(null);
  const [convertCourseId, setConvertCourseId] = useState('');
  const [convertBusy, setConvertBusy] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadEnquiries = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: '1',
        pageSize: '50',
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiRequest<PaginatedResponse<EnquiryDTO>>(`/enquiries?${qs.toString()}`);
      setEnquiries(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load enquiries.');
    } finally {
      setLoading(false);
    }
  }, [canRead, debouncedSearch, statusFilter]);

  const handleLogFollowup = async (e: FormEvent) => {
    e.preventDefault();
    if (!followupTarget) return;
    if (fuNextDate && fuNextDate < todayIstIso()) {
      setFormError('Next follow-up date cannot be in the past.');
      return;
    }
    setFuBusy(true);
    setFormError(null);
    try {
      await apiRequest(`/enquiries/${followupTarget.id}/followups`, {
        method: 'POST',
        body: {
          outcome: fuOutcome.trim(),
          nextStatus: fuNextStatus,
          ...(fuNextDate ? { nextFollowUpDate: fuNextDate } : {}),
          ...(fuNotes.trim() ? { notes: fuNotes.trim() } : {}),
        },
      });
      setFollowupTarget(null);
      setFuOutcome('');
      setFuNotes('');
      pushToast('success', `Follow-up logged for ${followupTarget.fullName}.`);
      setFeedback(`Follow-up logged for ${followupTarget.fullName}.`);
      await loadEnquiries();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to log follow-up.');
    } finally {
      setFuBusy(false);
    }
  };

  useEffect(() => {
    void loadEnquiries();
    if (canRead && hasPermission(PERMISSIONS.COURSE_READ)) {
      void apiRequest<{ data: CourseDTO[] }>('/courses')
        .then((res) => setCourses(res.data.filter((c) => c.isActive)))
        .catch(() => {});
    }
  }, [loadEnquiries, canRead, hasPermission]);

  // Live duplicate-phone warning (FR-LEAD-05 — never auto-merges)
  useEffect(() => {
    if (!showCreate || phone.replace(/\D/g, '').length < 6) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      void apiRequest<{ data: DuplicateHit[] }>(
        `/enquiries/duplicates?phone=${encodeURIComponent(phone)}`,
      )
        .then((res) => setDuplicates(res.data))
        .catch(() => setDuplicates([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [showCreate, phone]);

  if (!canRead) return <ForbiddenPage />;

  const minFollowUpDate = todayIstIso();

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (followUpDate && followUpDate < todayIstIso()) {
      setFormError('Follow-up date cannot be in the past.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest('/enquiries', {
        method: 'POST',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          source,
          ...(interestedCourseId ? { interestedCourseId } : {}),
          pickupRequired,
          ...(followUpDate ? { followUpDate } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      setShowCreate(false);
      setFullName('');
      setPhone('');
      setNotes('');
      setFollowUpDate('');
      setDuplicates([]);
      setFeedback('Enquiry recorded.');
      await loadEnquiries();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setConvertBusy(true);
    setFormError(null);
    try {
      const res = await apiRequest<{ data: { learner: { id: string } } }>(
        `/enquiries/${convertTarget.id}/convert`,
        {
          method: 'POST',
          body: {
            ...(convertCourseId ? { courseId: convertCourseId } : {}),
          },
        },
      );
      setConvertTarget(null);
      navigate(`/learners/${res.data.learner.id}`);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to convert enquiry.');
    } finally {
      setConvertBusy(false);
    }
  };

  const statusTone = (status: EnquiryStatus) => {
    if (status === 'CONVERTED') return 'success' as const;
    if (status === 'LOST') return 'danger' as const;
    if (status === 'NEW') return 'info' as const;
    return 'warning' as const;
  };

  return (
    <div>
      <PageHeader
        kicker="Admissions"
        title="Enquiries"
        subtitle="Capture calls, walk-ins, and WhatsApp leads. Convert directly without re-entering data."
        actions={
          canManage ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => {
                setFormError(null);
                setDuplicates([]);
                setShowCreate(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>New enquiry</span>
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

      <div className="fg-toolbar">
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
          <Search
            size={16}
            aria-hidden="true"
            style={{ position: 'absolute', left: 12, top: 14, color: 'var(--fg-text-muted)' }}
          />
          <input
            className="fg-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search name or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="fg-select"
          style={{ maxWidth: 200 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {ENQUIRY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : enquiries.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No enquiries yet</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Record your first incoming call, walk-in, or WhatsApp enquiry.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Prospect</th>
                <th>Source</th>
                <th>Course Interest</th>
                <th>Follow-up</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {enquiries.map((enq) => (
                <tr key={enq.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{enq.fullName}</div>
                    <div className="fg-small fg-muted">{enq.phone}</div>
                  </td>
                  <td className="fg-small fg-muted">{enq.source.replace(/_/g, ' ')}</td>
                  <td>{enq.interestedCourseName ?? <span className="fg-muted">Not selected</span>}</td>
                  <td className="fg-small fg-tnum">
                    {enq.followUpDate ? (
                      <div>
                        <div>{formatIstDateLabel(enq.followUpDate, 'short')}</div>
                        {!enq.convertedLearnerId && enq.status !== 'LOST' && enq.followUpDate === minFollowUpDate && (
                          <span style={{ color: 'var(--fg-warning-text)', fontWeight: 600 }}>Due today</span>
                        )}
                        {!enq.convertedLearnerId && enq.status !== 'LOST' && enq.followUpDate < minFollowUpDate && (
                          <span style={{ color: 'var(--fg-danger)', fontWeight: 600 }}>Overdue</span>
                        )}
                      </div>
                    ) : (
                      <span className="fg-muted">None scheduled</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge tone={statusTone(enq.status)} label={enq.status.replace(/_/g, ' ')} />
                  </td>
                  <td>
                    <div className="fg-row-actions">
                      {enq.convertedLearnerId ? (
                        <Link to={`/learners/${enq.convertedLearnerId}`} className="fg-btn">
                          Open learner
                        </Link>
                      ) : (
                        <>
                          {canManage && (
                            <button
                              type="button"
                              className="fg-btn"
                              onClick={() => {
                                setFormError(null);
                                setFollowupTarget(enq);
                                setFuOutcome('');
                                setFuNotes('');
                                setFuNextDate(
                                  enq.followUpDate && enq.followUpDate >= minFollowUpDate
                                    ? enq.followUpDate
                                    : minFollowUpDate,
                                );
                              }}
                            >
                              Follow-up
                            </button>
                          )}
                          {canConvert && (
                            <button
                              type="button"
                              className="fg-btn fg-btn-primary"
                              onClick={() => {
                                setFormError(null);
                                setConvertTarget(enq);
                                setConvertCourseId(enq.interestedCourseId ?? '');
                              }}
                            >
                              Convert
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <Modal title="New enquiry" onClose={() => setShowCreate(false)} ariaLabelledBy="new-enq-title">
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            {duplicates.length > 0 && (
              <div className="fg-alert" style={{ background: 'var(--fg-warning-soft)', color: 'var(--fg-warning)' }} role="status">
                <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Possible duplicate enquiry found</strong>
                  <div className="fg-small">
                    {duplicates.map((d) => `${d.fullName} (${d.phone}, ${d.status})`).join('; ')}.
                    Records will not be auto-merged.
                  </div>
                </div>
              </div>
            )}
            <form onSubmit={(e) => void handleCreate(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-name">
                  Full name
                </label>
                <input
                  id="enq-name"
                  className="fg-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-phone">
                  Phone number
                </label>
                <input
                  id="enq-phone"
                  className="fg-input"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-source">
                  Source
                </label>
                <select
                  id="enq-source"
                  className="fg-select"
                  value={source}
                  onChange={(e) => setSource(e.target.value as EnquirySource)}
                >
                  {ENQUIRY_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-course">
                  Course interest (optional)
                </label>
                <select
                  id="enq-course"
                  className="fg-select"
                  value={interestedCourseId}
                  onChange={(e) => setInterestedCourseId(e.target.value)}
                >
                  <option value="">Select later</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatInrPaise(c.basePricePaise)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-followup">
                  Follow-up date (optional)
                </label>
                <input
                  id="enq-followup"
                  className="fg-input"
                  type="date"
                  min={minFollowUpDate}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={pickupRequired}
                  onChange={(e) => setPickupRequired(e.target.checked)}
                />
                Interested in home pickup
              </label>
              <div className="fg-field">
                <label className="fg-label" htmlFor="enq-notes">
                  Notes (optional)
                </label>
                <input
                  id="enq-notes"
                  className="fg-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Save enquiry'}
                </button>
              </div>
            </form>
        </Modal>
      )}

      {followupTarget && (
        <Modal
          title={`Log follow-up — ${followupTarget.fullName}`}
          subtitle={followupTarget.phone}
          onClose={() => setFollowupTarget(null)}
          ariaLabelledBy="fu-title"
        >
          {formError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          <form onSubmit={(e) => void handleLogFollowup(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="fu-outcome">Outcome</label>
              <input
                id="fu-outcome"
                className="fg-input"
                placeholder="e.g., Spoke on call, wants evening trial"
                required
                value={fuOutcome}
                onChange={(e) => setFuOutcome(e.target.value)}
              />
            </div>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="fu-status">Next status</label>
                <select
                  id="fu-status"
                  className="fg-select"
                  value={fuNextStatus}
                  onChange={(e) => setFuNextStatus(e.target.value as typeof fuNextStatus)}
                >
                  <option value="CONTACTED">Contacted</option>
                  <option value="TRIAL_REQUESTED">Trial Requested</option>
                  <option value="TRIAL_SCHEDULED">Trial Scheduled</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="fu-date">Next follow-up date</label>
                <input
                  id="fu-date"
                  type="date"
                  min={minFollowUpDate}
                  className="fg-input"
                  value={fuNextDate}
                  onChange={(e) => setFuNextDate(e.target.value)}
                />
              </div>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="fu-notes">Notes (optional)</label>
              <input
                id="fu-notes"
                className="fg-input"
                value={fuNotes}
                onChange={(e) => setFuNotes(e.target.value)}
              />
            </div>
            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="fg-btn" onClick={() => setFollowupTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={fuBusy}>
                {fuBusy ? 'Saving…' : 'Save follow-up'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {convertTarget && (
        <Modal
          title="Convert enquiry to learner"
          subtitle={`Reuses details for ${convertTarget.fullName} (${convertTarget.phone}).`}
          onClose={() => setConvertTarget(null)}
          ariaLabelledBy="conv-title"
        >
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleConvert(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="conv-course">
                  Enrol in course (optional)
                </label>
                <select
                  id="conv-course"
                  className="fg-select"
                  value={convertCourseId}
                  onChange={(e) => setConvertCourseId(e.target.value)}
                >
                  <option value="">Create learner only</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatInrPaise(c.basePricePaise)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setConvertTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={convertBusy}>
                  {convertBusy ? 'Converting…' : 'Confirm conversion'}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
