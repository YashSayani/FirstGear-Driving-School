import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  DOCUMENT_TYPES,
  PERMISSIONS,
  SKILL_LABELS,
  type CourseDTO,
  type DocumentType,
  type LearnerDetailDTO,
  type LearnerProgressSummaryDTO,
} from '@firstgear/shared';
import { AlertCircle, ArrowLeft, Download, Upload } from 'lucide-react';
import {
  ApiClientError,
  apiRequest,
  apiUpload,
  formatInrPaise,
  formatIstDateTime,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';

export function LearnerDetailPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const { hasPermission } = useAuth();
  const canEnrol = hasPermission(PERMISSIONS.ENROLMENT_CREATE);
  const canUpload = hasPermission(PERMISSIONS.DOCUMENT_UPLOAD);
  const canVerify = hasPermission(PERMISSIONS.DOCUMENT_VERIFY);

  const [learner, setLearner] = useState<LearnerDetailDTO | null>(null);
  const [progress, setProgress] = useState<LearnerProgressSummaryDTO | null>(null);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [courseId, setCourseId] = useState('');
  const [enrolBusy, setEnrolBusy] = useState(false);

  const [docType, setDocType] = useState<DocumentType>('ID_PROOF');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  const [rejectDocId, setRejectDocId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadDetail = useCallback(async () => {
    if (!learnerId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: LearnerDetailDTO }>(`/learners/${learnerId}`);
      setLearner(res.data);
      const prog = await apiRequest<{ data: LearnerProgressSummaryDTO }>(
        `/learners/${learnerId}/progress`,
      ).catch(() => null);
      if (prog) setProgress(prog.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load learner profile.');
    } finally {
      setLoading(false);
    }
  }, [learnerId]);

  useEffect(() => {
    void loadDetail();
    if (hasPermission(PERMISSIONS.COURSE_READ)) {
      void apiRequest<{ data: CourseDTO[] }>('/courses')
        .then((res) => {
          const active = res.data.filter((c) => c.isActive);
          setCourses(active);
          if (active[0]) setCourseId(active[0].id);
        })
        .catch(() => {});
    }
  }, [loadDetail, hasPermission]);

  const handleEnrol = async (e: FormEvent) => {
    e.preventDefault();
    if (!learnerId || !courseId) return;
    setEnrolBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/learners/${learnerId}/enrolments`, {
        method: 'POST',
        body: { courseId },
      });
      setFeedback('Learner enrolled. Price and entitlements snapshotted to ledger.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to enrol learner.');
    } finally {
      setEnrolBusy(false);
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!learnerId || !selectedFile) return;
    setUploadBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('documentType', docType);
      form.append('file', selectedFile);
      await apiUpload(`/learners/${learnerId}/documents`, form);
      setSelectedFile(null);
      setFeedback('Document uploaded for verification.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Document upload failed.');
    } finally {
      setUploadBusy(false);
    }
  };

  const handleVerify = async (docId: string) => {
    setError(null);
    try {
      await apiRequest(`/documents/${docId}/review`, {
        method: 'PATCH',
        body: { status: 'VERIFIED' },
      });
      setFeedback('Document marked verified.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not verify document.');
    }
  };

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectDocId) return;
    setError(null);
    try {
      await apiRequest(`/documents/${rejectDocId}/review`, {
        method: 'PATCH',
        body: { status: 'REJECTED', rejectionReason: rejectionReason.trim() },
      });
      setRejectDocId(null);
      setRejectionReason('');
      setFeedback('Document rejected with reason recorded.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not reject document.');
    }
  };

  if (loading) {
    return (
      <div className="fg-card">
        <div className="fg-skeleton" style={{ width: '40%', marginBottom: 12 }} />
        <div className="fg-skeleton" />
      </div>
    );
  }

  if (!learner) {
    return (
      <div className="fg-card">
        <h1 className="fg-h2">Learner not found</h1>
        <p className="fg-muted">{error ?? 'The requested learner record is unavailable.'}</p>
        <Link to="/learners" className="fg-btn">
          Back to learners
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <Link to="/learners" className="fg-small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to learners
        </Link>
        <div className="fg-page-header" style={{ marginTop: 8, marginBottom: 0 }}>
          <div>
            <h1 className="fg-h1">{learner.fullName}</h1>
            <p className="fg-muted" style={{ margin: '4px 0 0' }}>
              {learner.learnerCode} · {learner.phone}
              {learner.email ? ` · ${learner.email}` : ''}
            </p>
          </div>
          <StatusBadge
            tone={learner.isActive ? 'success' : 'warning'}
            label={learner.isActive ? 'Active' : 'Inactive'}
          />
        </div>
      </div>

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

      {/* Enrolments & Ledger-Derived Entitlements */}
      <section className="fg-card">
        <h2 className="fg-h2">Course Enrolments &amp; Entitlements</h2>
        {canEnrol && courses.length > 0 && (
          <form
            onSubmit={(e) => void handleEnrol(e)}
            style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12, marginBottom: 16 }}
          >
            <select
              className="fg-select"
              style={{ maxWidth: 320 }}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              aria-label="Course to enrol"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {formatInrPaise(c.basePricePaise)}
                </option>
              ))}
            </select>
            <button type="submit" className="fg-btn fg-btn-primary" disabled={enrolBusy}>
              {enrolBusy ? 'Enrolling…' : 'Enrol in course'}
            </button>
          </form>
        )}

        {learner.enrolments.length === 0 ? (
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            No enrolments yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {learner.enrolments.map((enr) => (
              <div
                key={enr.id}
                style={{
                  border: '1px solid var(--fg-border)',
                  borderRadius: 8,
                  padding: 16,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{enr.courseNameSnapshot}</strong> ({formatInrPaise(enr.agreedPricePaise)} snapshot)
                    <div className="fg-small fg-muted">
                      {enr.lessonDurationMinutesSnapshot} min/lesson · Enrolled {formatIstDateTime(enr.createdAt)}
                    </div>
                  </div>
                  <StatusBadge tone="success" label={enr.status} />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {enr.balances.map((b) => (
                    <span key={b.entitlementType} className="fg-badge fg-badge-info">
                      {b.entitlementType.replace(/_/g, ' ')}: {b.remaining}/{b.purchased} remaining
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cross-Instructor Progress & Skill Assessments (FR-LESSON-05, FR-LESSON-06) */}
      <section className="fg-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
          <div>
            <h2 className="fg-h2">Progress &amp; Skill Assessments</h2>
            <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
              Shared across assigned instructors so progress is never lost on instructor changes.
            </p>
          </div>
          <StatusBadge tone="warning" label="Scale: Policy pending (1–5)" />
        </div>

        {!progress || progress.totals.recorded === 0 ? (
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            No lesson assessments recorded yet. Record attendance and skill ratings from the Schedule
            page.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <StatusBadge tone="success" label={`${progress.totals.completed} Completed`} />
              <StatusBadge tone="warning" label={`${progress.totals.noShow} No-Show`} />
              <StatusBadge tone="danger" label={`${progress.totals.disrupted} Disrupted`} />
            </div>

            {progress.skills.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
                {progress.skills.map((s) => (
                  <div
                    key={s.skillCode}
                    style={{
                      border: '1px solid var(--fg-border)',
                      borderRadius: 8,
                      padding: 12,
                      background: 'var(--fg-bg)',
                    }}
                  >
                    <div className="fg-small fg-muted">{s.label}</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--fg-primary)' }}>
                      {s.latestRating}/5{' '}
                      <span className="fg-small fg-muted" style={{ fontWeight: 500 }}>
                        (avg {s.averageRating})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {progress.records.map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    border: '1px solid var(--fg-border)',
                    borderRadius: 8,
                    padding: 14,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{formatIstDateTime(rec.lessonStartsAt)}</strong> · {rec.instructorName}
                      <div className="fg-small fg-muted">
                        Attendance: {rec.attendanceStatus}
                        {rec.elapsedMinutes !== null ? ` · ${rec.elapsedMinutes} min elapsed` : ''}
                      </div>
                    </div>
                    <StatusBadge
                      tone={
                        rec.outcome === 'COMPLETED'
                          ? 'success'
                          : rec.outcome === 'DISRUPTED'
                            ? 'danger'
                            : 'warning'
                      }
                      label={rec.outcome.replace(/_/g, ' ')}
                    />
                  </div>
                  {rec.topicsPractised && (
                    <p style={{ margin: '8px 0 0' }}>
                      <strong>Topics:</strong> {rec.topicsPractised}
                    </p>
                  )}
                  {rec.nextSteps && (
                    <p style={{ margin: '4px 0 0' }}>
                      <strong>Next steps:</strong> {rec.nextSteps}
                    </p>
                  )}
                  {rec.notes && (
                    <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
                      {rec.notes}
                    </p>
                  )}
                  {rec.skills.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {rec.skills.map((s) => (
                        <span key={s.skillCode} className="fg-badge fg-badge-info">
                          {SKILL_LABELS[s.skillCode]}: {s.rating}/5
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Documents Checklist */}
      <section className="fg-card">
        <h2 className="fg-h2">Document Checklist</h2>
        {canUpload && (
          <form
            onSubmit={(e) => void handleUpload(e)}
            style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12, marginBottom: 16, alignItems: 'center' }}
          >
            <select
              className="fg-select"
              style={{ maxWidth: 220 }}
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
              aria-label="Document type"
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              aria-label="Choose PDF, JPEG, or PNG file"
            />
            <button type="submit" className="fg-btn fg-btn-primary" disabled={!selectedFile || uploadBusy}>
              <Upload size={16} aria-hidden="true" />
              <span>{uploadBusy ? 'Uploading…' : 'Upload'}</span>
            </button>
          </form>
        )}

        {learner.documents.length === 0 ? (
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            No documents uploaded yet. Accepted formats: PDF, JPEG, PNG (max 5 MB).
          </p>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Filename</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {learner.documents.map((d) => (
                  <tr key={d.id}>
                    <td>{d.documentType.replace(/_/g, ' ')}</td>
                    <td>
                      <div>{d.originalFilename}</div>
                      {d.rejectionReason && (
                        <div className="fg-small" style={{ color: 'var(--fg-danger)' }}>
                          Reason: {d.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusBadge
                        tone={
                          d.status === 'VERIFIED'
                            ? 'success'
                            : d.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                        label={d.status}
                      />
                    </td>
                    <td>
                      <div className="fg-row-actions">
                        <a
                          href={`/api/v1/documents/${d.id}/download`}
                          className="fg-btn"
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>Download</span>
                        </a>
                        {canVerify && d.status !== 'VERIFIED' && (
                          <button
                            type="button"
                            className="fg-btn fg-btn-primary"
                            onClick={() => void handleVerify(d.id)}
                          >
                            Verify
                          </button>
                        )}
                        {canVerify && d.status !== 'REJECTED' && (
                          <button
                            type="button"
                            className="fg-btn"
                            onClick={() => {
                              setRejectDocId(d.id);
                              setRejectionReason('');
                            }}
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {rejectDocId && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reject-doc-title">
          <div className="fg-card fg-modal">
            <h2 id="reject-doc-title" className="fg-h2">
              Reject document
            </h2>
            <form onSubmit={(e) => void handleReject(e)} style={{ marginTop: 12 }}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="reject-reason">
                  Reason (required)
                </label>
                <input
                  id="reject-reason"
                  className="fg-input"
                  required
                  minLength={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setRejectDocId(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-danger">
                  Confirm reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
