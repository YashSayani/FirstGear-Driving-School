import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ATTENDANCE_STATUSES,
  LESSON_OUTCOMES,
  LESSON_STATUSES,
  PERMISSIONS,
  SKILL_CODES,
  SKILL_LABELS,
  type AttendanceStatus,
  type InstructorDTO,
  type LearnerDetailDTO,
  type LearnerDTO,
  type LessonDTO,
  type LessonOutcome,
  type LessonRecordDTO,
  type LessonStatus,
  type PaginatedResponse,
  type SkillCode,
  type VehicleDTO,
} from '@firstgear/shared';
import { AlertCircle, CalendarPlus, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function SchedulePage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.LESSON_READ);
  const canBook = hasPermission(PERMISSIONS.LESSON_SCHEDULE);
  const canCancel = hasPermission(PERMISSIONS.LESSON_CANCEL);
  const canRecord = hasPermission(PERMISSIONS.ATTENDANCE_RECORD);
  const canOverride = hasPermission(PERMISSIONS.ATTENDANCE_OVERRIDE);

  const [lessons, setLessons] = useState<LessonDTO[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Booking modal resources
  const [showBook, setShowBook] = useState(false);
  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [learnerEnrolments, setLearnerEnrolments] = useState<LearnerDetailDTO['enrolments']>([]);
  const [enrolmentId, setEnrolmentId] = useState('');
  const [instructors, setInstructors] = useState<InstructorDTO[]>([]);
  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [instructorId, setInstructorId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeInput, setTimeInput] = useState('09:00');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<LessonDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Lesson Record & Skill Assessment modal (Phase 4)
  const [recordTarget, setRecordTarget] = useState<LessonDTO | null>(null);
  const [existingRecord, setExistingRecord] = useState<LessonRecordDTO | null>(null);
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('PRESENT');
  const [outcome, setOutcome] = useState<LessonOutcome>('COMPLETED');
  const [elapsedMinutes, setElapsedMinutes] = useState('');
  const [topicsPractised, setTopicsPractised] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [skillRatings, setSkillRatings] = useState<Partial<Record<SkillCode, number>>>({});
  const [overrideReason, setOverrideReason] = useState('');
  const [recordBusy, setRecordBusy] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  const loadLessons = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: '1',
        pageSize: '50',
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiRequest<PaginatedResponse<LessonDTO>>(`/lessons?${qs.toString()}`);
      setLessons(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load schedule.');
    } finally {
      setLoading(false);
    }
  }, [canRead, dateFilter, statusFilter]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const openBookModal = async () => {
    setFormError(null);
    setShowBook(true);
    try {
      const [lr, inst, veh] = await Promise.all([
        apiRequest<PaginatedResponse<LearnerDTO>>('/learners?pageSize=100'),
        apiRequest<{ data: InstructorDTO[] }>('/instructors'),
        apiRequest<{ data: VehicleDTO[] }>('/vehicles'),
      ]);
      setLearners(lr.data);
      setInstructors(inst.data.filter((i) => i.isActive && i.employmentStatus === 'ACTIVE'));
      setVehicles(veh.data.filter((v) => v.status === 'AVAILABLE' || v.status === 'ASSIGNED'));
      if (inst.data[0]) setInstructorId(inst.data[0].id);
      if (veh.data[0]) setVehicleId(veh.data[0].id);
      if (lr.data[0]) {
        setSelectedLearnerId(lr.data[0].id);
        const detail = await apiRequest<{ data: LearnerDetailDTO }>(`/learners/${lr.data[0].id}`);
        const active = detail.data.enrolments.filter((e) => e.status === 'ACTIVE');
        setLearnerEnrolments(active);
        setEnrolmentId(active[0]?.id ?? '');
      }
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Could not load booking options.');
    }
  };

  const handleLearnerChange = async (newLearnerId: string) => {
    setSelectedLearnerId(newLearnerId);
    setEnrolmentId('');
    setLearnerEnrolments([]);
    if (!newLearnerId) return;
    try {
      const detail = await apiRequest<{ data: LearnerDetailDTO }>(`/learners/${newLearnerId}`);
      const active = detail.data.enrolments.filter((e) => e.status === 'ACTIVE');
      setLearnerEnrolments(active);
      setEnrolmentId(active[0]?.id ?? '');
    } catch {
      setLearnerEnrolments([]);
    }
  };

  if (!canRead) return <ForbiddenPage />;

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrolmentId || !instructorId || !vehicleId) {
      setFormError('Select an enrolled learner, instructor, and vehicle.');
      return;
    }
    setBookingBusy(true);
    setFormError(null);
    setFeedback(null);
    try {
      const startsAtIso = `${dateInput}T${timeInput}:00+05:30`;
      await apiRequest('/lessons', {
        method: 'POST',
        body: {
          enrolmentId,
          instructorId,
          vehicleId,
          entitlementType: 'PRACTICAL',
          startsAt: startsAtIso,
        },
      });
      setShowBook(false);
      setFeedback('Lesson booked. Double-booking conflict check passed.');
      await loadLessons();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Booking failed.');
    } finally {
      setBookingBusy(false);
    }
  };

  const openRecordModal = async (lesson: LessonDTO) => {
    setRecordTarget(lesson);
    setExistingRecord(null);
    setAttendanceStatus('PRESENT');
    setOutcome(
      lesson.status === 'NO_SHOW'
        ? 'NO_SHOW'
        : lesson.status === 'DISRUPTED'
          ? 'DISRUPTED'
          : 'COMPLETED',
    );
    setElapsedMinutes('');
    setTopicsPractised('');
    setRecordNotes('');
    setNextSteps('');
    setSkillRatings({});
    setOverrideReason('');
    setRecordError(null);

    try {
      const res = await apiRequest<{ data: LessonRecordDTO | null }>(
        `/lessons/${lesson.id}/record`,
      );
      if (res.data) {
        setExistingRecord(res.data);
        setAttendanceStatus(res.data.attendanceStatus);
        setOutcome(res.data.outcome);
        setElapsedMinutes(res.data.elapsedMinutes !== null ? String(res.data.elapsedMinutes) : '');
        setTopicsPractised(res.data.topicsPractised ?? '');
        setRecordNotes(res.data.notes ?? '');
        setNextSteps(res.data.nextSteps ?? '');
        const map: Partial<Record<SkillCode, number>> = {};
        for (const s of res.data.skills) map[s.skillCode] = s.rating;
        setSkillRatings(map);
      }
    } catch {
      // Allow filling new form if record wasn't loaded
    }
  };

  const handleSaveRecord = async (e: FormEvent) => {
    e.preventDefault();
    if (!recordTarget) return;
    setRecordBusy(true);
    setRecordError(null);
    try {
      const skills = Object.entries(skillRatings)
        .filter(([, rating]) => typeof rating === 'number' && rating >= 1 && rating <= 5)
        .map(([skillCode, rating]) => ({
          skillCode: skillCode as SkillCode,
          rating: rating as number,
        }));

      await apiRequest(`/lessons/${recordTarget.id}/record`, {
        method: 'PUT',
        body: {
          attendanceStatus,
          outcome,
          ...(elapsedMinutes.trim() ? { elapsedMinutes: Number(elapsedMinutes) } : {}),
          ...(topicsPractised.trim() ? { topicsPractised: topicsPractised.trim() } : {}),
          ...(recordNotes.trim() ? { notes: recordNotes.trim() } : {}),
          ...(nextSteps.trim() ? { nextSteps: nextSteps.trim() } : {}),
          skills,
          ...(existingRecord ? { overrideReason: overrideReason.trim() } : {}),
        },
      });
      setRecordTarget(null);
      setFeedback(
        outcome === 'COMPLETED'
          ? 'Lesson record saved. 1 practical session deducted once from ledger.'
          : `Lesson recorded as ${outcome.replace(/_/g, ' ')}. No session auto-consumed (policy pending).`,
      );
      await loadLessons();
    } catch (err) {
      setRecordError(err instanceof ApiClientError ? err.message : 'Could not save lesson record.');
    } finally {
      setRecordBusy(false);
    }
  };

  const handleCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ data: { late: boolean; sessionConsumed: boolean } }>(
        `/lessons/${cancelTarget.id}/cancel`,
        {
          method: 'POST',
          body: { reason: cancelReason.trim() },
        },
      );
      setCancelTarget(null);
      setCancelReason('');
      setFeedback(
        res.data.sessionConsumed
          ? 'Lesson cancelled (< 3h notice): 1 session consumed per policy.'
          : 'Lesson cancelled (≥ 3h notice): no session consumed; slot released.',
      );
      await loadLessons();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel lesson.');
    }
  };

  const isLatePreview = (lesson: LessonDTO) =>
    new Date(lesson.startsAt).getTime() - Date.now() < 3 * 60 * 60 * 1000;

  const toneForStatus = (status: LessonStatus) => {
    if (status === 'COMPLETED') return 'success' as const;
    if (status === 'CANCELLED' || status === 'DISRUPTED') return 'danger' as const;
    if (status === 'NO_SHOW') return 'warning' as const;
    return 'info' as const;
  };

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Schedule</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            6:00 AM–8:00 PM IST. Database exclusion constraints prevent double-booking under
            concurrency.
          </p>
        </div>
        {canBook && (
          <button type="button" className="fg-btn fg-btn-primary" onClick={() => void openBookModal()}>
            <CalendarPlus size={16} aria-hidden="true" />
            <span>Book lesson</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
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
        <input
          type="date"
          className="fg-input"
          style={{ maxWidth: 200 }}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by date"
        />
        <select
          className="fg-select"
          style={{ maxWidth: 200 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {LESSON_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : lessons.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No lessons scheduled</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Book a lesson once you have an enrolled learner, an active instructor, and an available
            vehicle.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Learner</th>
                <th>Instructor</th>
                <th>Vehicle</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {lessons.map((l) => {
                const isActive =
                  l.status === 'SCHEDULED' || l.status === 'CONFIRMED' || l.status === 'IN_PROGRESS';
                return (
                  <tr key={l.id}>
                    <td className="fg-small">
                      <strong>{formatIstDateTime(l.startsAt)}</strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.learnerName}</div>
                      <div className="fg-small fg-muted">{l.learnerCode}</div>
                    </td>
                    <td>{l.instructorName}</td>
                    <td>
                      <div>{l.vehicleRegistration}</div>
                      <div className="fg-small fg-muted">{l.vehicleCategory}</div>
                    </td>
                    <td>
                      <StatusBadge tone={toneForStatus(l.status)} label={l.status} />
                      {l.sessionConsumed && (
                        <div className="fg-small fg-muted" style={{ marginTop: 4 }}>
                          1 session used
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="fg-row-actions">
                        {canRecord && l.status !== 'CANCELLED' && (isActive || canOverride) && (
                          <button
                            type="button"
                            className="fg-btn fg-btn-primary"
                            onClick={() => void openRecordModal(l)}
                          >
                            <ClipboardCheck size={15} aria-hidden="true" />
                            <span>{isActive ? 'Record lesson' : 'Edit record'}</span>
                          </button>
                        )}
                        {isActive && canCancel && (
                          <button
                            type="button"
                            className="fg-btn"
                            onClick={() => {
                              setCancelTarget(l);
                              setCancelReason('');
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showBook && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="book-title">
          <div className="fg-card fg-modal">
            <h2 id="book-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Book lesson
            </h2>
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleBook(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-learner">
                  Learner
                </label>
                <select
                  id="bk-learner"
                  className="fg-select"
                  value={selectedLearnerId}
                  onChange={(e) => void handleLearnerChange(e.target.value)}
                >
                  {learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullName} ({l.learnerCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-enr">
                  Enrolment
                </label>
                <select
                  id="bk-enr"
                  className="fg-select"
                  value={enrolmentId}
                  onChange={(e) => setEnrolmentId(e.target.value)}
                >
                  {learnerEnrolments.length === 0 ? (
                    <option value="">No active enrolment</option>
                  ) : (
                    learnerEnrolments.map((enr) => {
                      const prac = enr.balances.find((b) => b.entitlementType === 'PRACTICAL');
                      return (
                        <option key={enr.id} value={enr.id}>
                          {enr.courseNameSnapshot} ({prac?.remaining ?? 0} practical left)
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-inst">
                  Instructor
                </label>
                <select
                  id="bk-inst"
                  className="fg-select"
                  value={instructorId}
                  onChange={(e) => setInstructorId(e.target.value)}
                >
                  {instructors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.fullName} ({i.vehicleCategories.join(', ')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-veh">
                  Vehicle
                </label>
                <select
                  id="bk-veh"
                  className="fg-select"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.makeModel} ({v.vehicleCategory})
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-date">
                  Date
                </label>
                <input
                  id="bk-date"
                  type="date"
                  className="fg-input"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-time">
                  Start time (IST, 06:00–20:00)
                </label>
                <input
                  id="bk-time"
                  type="time"
                  className="fg-input"
                  required
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowBook(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={bookingBusy}>
                  {bookingBusy ? 'Checking & booking…' : 'Confirm booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {recordTarget && (
        <div
          className="fg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rec-title"
        >
          <div className="fg-card fg-modal" style={{ maxWidth: 620 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h2 id="rec-title" className="fg-h2">
                  {existingRecord ? 'Override lesson record' : 'Record attendance & progress'}
                </h2>
                <p className="fg-small fg-muted" style={{ margin: '4px 0 12px' }}>
                  {recordTarget.learnerName} · {formatIstDateTime(recordTarget.startsAt)}
                </p>
              </div>
              <StatusBadge tone="warning" label="Scale: Policy pending (1–5)" />
            </div>

            {recordError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{recordError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveRecord(e)}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rec-att">
                    Attendance
                  </label>
                  <select
                    id="rec-att"
                    className="fg-select"
                    value={attendanceStatus}
                    onChange={(e) => setAttendanceStatus(e.target.value as AttendanceStatus)}
                  >
                    {ATTENDANCE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fg-field">
                  <label className="fg-label" htmlFor="rec-out">
                    Lesson outcome
                  </label>
                  <select
                    id="rec-out"
                    className="fg-select"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as LessonOutcome)}
                  >
                    {LESSON_OUTCOMES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(outcome === 'NO_SHOW' || outcome === 'DISRUPTED') && (
                <div className="fg-alert fg-alert-warning" role="status">
                  <span className="fg-small">
                    {outcome === 'NO_SHOW'
                      ? 'Policy pending (OD-02): Recording No-Show does NOT automatically consume a session.'
                      : 'Policy pending (OD-03): Disrupted lesson is saved as Pending Review and does NOT automatically consume or refund.'}
                  </span>
                </div>
              )}

              {outcome === 'DISRUPTED' && (
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rec-elapsed">
                    Elapsed minutes
                  </label>
                  <input
                    id="rec-elapsed"
                    type="number"
                    min="0"
                    max="240"
                    className="fg-input"
                    value={elapsedMinutes}
                    onChange={(e) => setElapsedMinutes(e.target.value)}
                  />
                </div>
              )}

              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-topics">
                  Topics practised
                </label>
                <input
                  id="rec-topics"
                  className="fg-input"
                  placeholder="e.g. Clutch bite point, parallel parking, turns"
                  value={topicsPractised}
                  onChange={(e) => setTopicsPractised(e.target.value)}
                />
              </div>

              <div className="fg-field">
                <span className="fg-label">Skill ratings (1–5, optional)</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8 }}>
                  {SKILL_CODES.map((code) => (
                    <label
                      key={code}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        border: '1px solid var(--fg-border)',
                        borderRadius: 8,
                        padding: '6px 10px',
                        fontSize: 13,
                      }}
                    >
                      <span>{SKILL_LABELS[code]}</span>
                      <select
                        aria-label={`${SKILL_LABELS[code]} rating`}
                        value={skillRatings[code] ?? ''}
                        onChange={(e) =>
                          setSkillRatings((prev) => ({
                            ...prev,
                            [code]: e.target.value ? Number(e.target.value) : undefined,
                          }))
                        }
                        style={{ minHeight: 32, borderRadius: 6, border: '1px solid var(--fg-border)' }}
                      >
                        <option value="">—</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}/5
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-next">
                  Recommended next steps
                </label>
                <input
                  id="rec-next"
                  className="fg-input"
                  placeholder="e.g. Practice hill start in light traffic"
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                />
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-notes">
                  Instructor notes
                </label>
                <input
                  id="rec-notes"
                  className="fg-input"
                  value={recordNotes}
                  onChange={(e) => setRecordNotes(e.target.value)}
                />
              </div>

              {existingRecord && (
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rec-override">
                    Override reason (required for audit)
                  </label>
                  <input
                    id="rec-override"
                    className="fg-input"
                    required
                    minLength={3}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                  />
                </div>
              )}

              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setRecordTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={recordBusy}>
                  {recordBusy ? 'Saving…' : existingRecord ? 'Save override' : 'Save lesson record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cnl-title">
          <div className="fg-card fg-modal">
            <h2 id="cnl-title" className="fg-h2">
              Cancel lesson?
            </h2>
            <p className="fg-muted" style={{ marginTop: 8 }}>
              {isLatePreview(cancelTarget)
                ? 'This lesson starts in less than 3 hours. Cancelling now WILL consume 1 session under the 3-hour policy.'
                : 'This lesson starts in 3 hours or more. Cancelling now will NOT consume a session and will release the slot.'}
            </p>
            <form onSubmit={(e) => void handleCancel(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="cnl-reason">
                  Reason (required)
                </label>
                <input
                  id="cnl-reason"
                  className="fg-input"
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setCancelTarget(null)}>
                  Keep lesson
                </button>
                <button type="submit" className="fg-btn fg-btn-danger">
                  Confirm cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
