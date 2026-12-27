import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  DOCUMENT_TYPES,
  PERMISSIONS,
  SKILL_LABELS,
  type CourseDTO,
  type DocumentType,
  type GuardianLinkDTO,
  type LearnerDetailDTO,
  type LearnerProgressSummaryDTO,
} from '@firstgear/shared';
import { AlertCircle, ArrowLeft, Download, Pencil, Plus, Upload, Wallet } from 'lucide-react';
import {
  ApiClientError,
  apiRequest,
  apiUpload,
  formatInrPaise,
  formatIstDateTime,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Modal } from '../components/Modal';
import { SessionMeter } from '../components/SessionMeter';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function LearnerDetailPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canEnrol = hasPermission(PERMISSIONS.ENROLMENT_CREATE);
  const canUpload = hasPermission(PERMISSIONS.DOCUMENT_UPLOAD);
  const canVerify = hasPermission(PERMISSIONS.DOCUMENT_VERIFY);
  const canEdit = hasPermission(PERMISSIONS.LEARNER_UPDATE);
  const canInvoice = hasPermission(PERMISSIONS.PAYMENT_RECORD_OFFLINE);
  const canRevokeGuardian = hasPermission(PERMISSIONS.USER_MANAGE);

  const [learner, setLearner] = useState<LearnerDetailDTO | null>(null);
  const [progress, setProgress] = useState<LearnerProgressSummaryDTO | null>(null);
  const [guardians, setGuardians] = useState<GuardianLinkDTO[]>([]);
  const [courses, setCourses] = useState<CourseDTO[]>([]);

  // Edit profile modal
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editPickupAddress, setEditPickupAddress] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Add guardian link modal (BR-09, OD-09)
  const [showAddGuardian, setShowAddGuardian] = useState(false);
  const [gEmail, setGEmail] = useState('');
  const [gRel, setGRel] = useState('Parent');
  const [gCanSchedule, setGCanSchedule] = useState(true);
  const [gCanProgress, setGCanProgress] = useState(true);
  const [gCanPayments, setGCanPayments] = useState(false);
  const [gConsent, setGConsent] = useState('');
  const [gBusy, setGBusy] = useState(false);
  const [gError, setGError] = useState<string | null>(null);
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
      const [prog, gRes] = await Promise.all([
        apiRequest<{ data: LearnerProgressSummaryDTO }>(
          `/learners/${learnerId}/progress`,
        ).catch(() => null),
        apiRequest<{ data: GuardianLinkDTO[] }>(
          `/learners/${learnerId}/guardians`,
        ).catch(() => null),
      ]);
      if (prog) setProgress(prog.data);
      if (gRes) setGuardians(gRes.data);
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

  const activeCourseIds = new Set(
    (learner?.enrolments ?? [])
      .filter((enr) => enr.status === 'ACTIVE')
      .map((enr) => enr.courseId),
  );
  const selectedCourseAlreadyEnrolled = Boolean(courseId && activeCourseIds.has(courseId));
  const hasAvailableCourse = courses.some((c) => !activeCourseIds.has(c.id));

  useEffect(() => {
    if (courses.length === 0) return;
    if (courseId && !activeCourseIds.has(courseId)) return;
    const firstUnenrolled = courses.find((c) => !activeCourseIds.has(c.id));
    setCourseId(firstUnenrolled?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, learner?.enrolments]);

  const handleEnrol = async (e: FormEvent) => {
    e.preventDefault();
    if (enrolBusy || !learnerId || !courseId || selectedCourseAlreadyEnrolled) return;
    setEnrolBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/learners/${learnerId}/enrolments`, {
        method: 'POST',
        body: { courseId },
      });
      setFeedback('Learner enrolled. Price and entitlements snapshotted to ledger.');
      pushToast('success', 'Learner enrolled. Ready to create invoice.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to enrol learner.');
    } finally {
      setEnrolBusy(false);
    }
  };

  const openEditProfile = () => {
    if (!learner) return;
    setEditError(null);
    setEditName(learner.fullName);
    setEditPhone(learner.phone);
    setEditEmail(learner.email ?? '');
    setEditEmergencyName(learner.emergencyContactName ?? '');
    setEditEmergencyPhone(learner.emergencyContactPhone ?? '');
    setEditPickupAddress(learner.pickupAddress ?? '');
    setShowEditProfile(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!learnerId) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await apiRequest(`/learners/${learnerId}`, {
        method: 'PATCH',
        body: {
          fullName: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim() || null,
          emergencyContactName: editEmergencyName.trim() || null,
          emergencyContactPhone: editEmergencyPhone.trim() || null,
          pickupAddress: editPickupAddress.trim() || null,
        },
      });
      setShowEditProfile(false);
      pushToast('success', 'Learner profile updated.');
      await loadDetail();
    } catch (err) {
      setEditError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleAddGuardian = async (e: FormEvent) => {
    e.preventDefault();
    if (!learnerId) return;
    setGBusy(true);
    setGError(null);
    try {
      await apiRequest(`/learners/${learnerId}/guardians`, {
        method: 'POST',
        body: {
          guardianEmail: gEmail.trim(),
          relationship: gRel.trim(),
          canViewSchedule: gCanSchedule,
          canViewProgress: gCanProgress,
          canViewPayments: gCanPayments,
          consentNotes: gConsent.trim(),
        },
      });
      setShowAddGuardian(false);
      setGEmail('');
      setGConsent('');
      pushToast('success', 'Guardian linked with recorded consent.');
      await loadDetail();
    } catch (err) {
      setGError(err instanceof ApiClientError ? err.message : 'Unable to link guardian.');
    } finally {
      setGBusy(false);
    }
  };

  const handleRevokeGuardian = async (linkId: string) => {
    setError(null);
    try {
      await apiRequest(`/guardian-links/${linkId}/revoke`, { method: 'POST' });
      pushToast('info', 'Guardian access revoked. Learner history preserved.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to revoke guardian access.');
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
          <div className="fg-row-actions" style={{ alignItems: 'center' }}>
            <StatusBadge
              tone={learner.isActive ? 'success' : 'warning'}
              label={learner.isActive ? 'Active' : 'Inactive'}
            />
            {canEdit && (
              <button type="button" className="fg-btn" onClick={openEditProfile}>
                <Pencil size={15} aria-hidden="true" />
                <span>Edit profile</span>
              </button>
            )}
            {canInvoice && (
              <Link
                to={`/payments?learnerId=${learner.id}`}
                className="fg-btn fg-btn-primary"
              >
                <Wallet size={15} aria-hidden="true" />
                <span>Create invoice</span>
              </Link>
            )}
          </div>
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
              style={{ maxWidth: 340 }}
              value={courseId}
              disabled={!hasAvailableCourse || enrolBusy}
              onChange={(e) => setCourseId(e.target.value)}
              aria-label="Course to enrol"
            >
              {!hasAvailableCourse && <option value="">All active courses already enrolled</option>}
              {courses.map((c) => {
                const already = activeCourseIds.has(c.id);
                return (
                  <option key={c.id} value={c.id} disabled={already}>
                    {c.name} — {formatInrPaise(c.basePricePaise)}
                    {already ? ' (Already enrolled)' : ''}
                  </option>
                );
              })}
            </select>
            <button
              type="submit"
              className="fg-btn fg-btn-primary"
              disabled={enrolBusy || !courseId || selectedCourseAlreadyEnrolled || !hasAvailableCourse}
            >
              {enrolBusy
                ? 'Enrolling…'
                : !hasAvailableCourse
                  ? 'All courses enrolled'
                  : 'Enrol in course'}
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                  {enr.balances.map((b) =>
                    b.entitlementType === 'PRACTICAL' ? (
                      <SessionMeter
                        key={b.entitlementType}
                        label="Practical lessons"
                        purchased={b.purchased}
                        consumed={b.consumed}
                        reserved={0}
                        showReservePolicyNote
                      />
                    ) : (
                      <SessionMeter
                        key={b.entitlementType}
                        label={b.entitlementType.replace(/_/g, ' ')}
                        purchased={b.purchased}
                        consumed={b.consumed}
                        reserved={0}
                      />
                    ),
                  )}
                  {canInvoice && (
                    <div>
                      <Link
                        to={`/payments?learnerId=${learner.id}&enrolmentId=${enr.id}`}
                        className="fg-btn"
                      >
                        <Wallet size={15} aria-hidden="true" />
                        <span>Create invoice for this enrolment</span>
                      </Link>
                    </div>
                  )}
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

      {/* Parent / Guardian Consent Links (BR-09, OD-09) */}
      <section className="fg-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
          <div>
            <h2 className="fg-h2">Parent / Guardian Access</h2>
            <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
              Read-only access scoped strictly to this learner with recorded consent (BR-09). Revoking preserves learner history.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              className="fg-btn"
              onClick={() => {
                setGError(null);
                setShowAddGuardian(true);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Link guardian</span>
            </button>
          )}
        </div>
        {guardians.length === 0 ? (
          <p className="fg-small fg-muted" style={{ marginBottom: 0 }}>
            No linked parent/guardian accounts.
          </p>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Guardian</th>
                  <th>Relationship</th>
                  <th>Allowed views</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {guardians.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{g.guardianName}</div>
                      <div className="fg-small fg-muted">{g.guardianEmail}</div>
                    </td>
                    <td>{g.relationship}</td>
                    <td className="fg-small">
                      {[
                        g.canViewSchedule ? 'Schedule' : null,
                        g.canViewProgress ? 'Progress' : null,
                        g.canViewPayments ? 'Payments' : null,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'None'}
                    </td>
                    <td>
                      <StatusBadge
                        tone={g.revokedAt ? 'neutral' : 'success'}
                        label={g.revokedAt ? 'Revoked' : 'Active'}
                      />
                    </td>
                    <td>
                      {canRevokeGuardian && !g.revokedAt && (
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => void handleRevokeGuardian(g.id)}
                        >
                          Revoke access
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

      {showEditProfile && (
        <Modal
          title="Edit learner profile"
          onClose={() => setShowEditProfile(false)}
          ariaLabelledBy="edit-lrn-title"
        >
          {editError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{editError}</span>
            </div>
          )}
          <form onSubmit={(e) => void handleSaveProfile(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="ed-lrn-name">Full name</label>
              <input id="ed-lrn-name" className="fg-input" required value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="ed-lrn-phone">Phone</label>
                <input id="ed-lrn-phone" className="fg-input" required value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ed-lrn-email">Email</label>
                <input id="ed-lrn-email" type="email" className="fg-input" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
              </div>
            </div>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="ed-lrn-emg-name">Emergency contact</label>
                <input id="ed-lrn-emg-name" className="fg-input" value={editEmergencyName} onChange={(e) => setEditEmergencyName(e.target.value)} />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="ed-lrn-emg-phone">Emergency phone</label>
                <input id="ed-lrn-emg-phone" className="fg-input" value={editEmergencyPhone} onChange={(e) => setEditEmergencyPhone(e.target.value)} />
              </div>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="ed-lrn-pickup">Home pickup address</label>
              <input id="ed-lrn-pickup" className="fg-input" value={editPickupAddress} onChange={(e) => setEditPickupAddress(e.target.value)} />
            </div>
            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="fg-btn" onClick={() => setShowEditProfile(false)}>Cancel</button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={editBusy}>
                {editBusy ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showAddGuardian && (
        <Modal
          title="Link parent / guardian"
          subtitle="Account must already exist. Payment visibility defaults off (OD-09)."
          onClose={() => setShowAddGuardian(false)}
          ariaLabelledBy="add-guard-title"
        >
          {gError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{gError}</span>
            </div>
          )}
          <form onSubmit={(e) => void handleAddGuardian(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="g-email">Guardian account email</label>
              <input id="g-email" type="email" className="fg-input" required value={gEmail} onChange={(e) => setGEmail(e.target.value)} />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="g-rel">Relationship</label>
              <input id="g-rel" className="fg-input" required value={gRel} onChange={(e) => setGRel(e.target.value)} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
                <input type="checkbox" checked={gCanSchedule} onChange={(e) => setGCanSchedule(e.target.checked)} />
                <span className="fg-small">Can view schedule</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
                <input type="checkbox" checked={gCanProgress} onChange={(e) => setGCanProgress(e.target.checked)} />
                <span className="fg-small">Can view progress summary</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
                <input type="checkbox" checked={gCanPayments} onChange={(e) => setGCanPayments(e.target.checked)} />
                <span className="fg-small">Can view payment balance (optional consent)</span>
              </label>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="g-consent">Consent record (required)</label>
              <input id="g-consent" className="fg-input" required placeholder="e.g., Signed form collected at front desk" value={gConsent} onChange={(e) => setGConsent(e.target.value)} />
            </div>
            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="fg-btn" onClick={() => setShowAddGuardian(false)}>Cancel</button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={gBusy}>
                {gBusy ? 'Linking…' : 'Link guardian'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {rejectDocId && (
        <Modal
          title="Reject document"
          onClose={() => setRejectDocId(null)}
          ariaLabelledBy="reject-doc-title"
        >
            <form onSubmit={(e) => void handleReject(e)}>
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
        </Modal>
      )}
    </div>
  );
}
