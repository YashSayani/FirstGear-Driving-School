import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ATTENDANCE_STATUSES,
  LESSON_OUTCOMES,
  LESSON_STATUSES,
  PERMISSIONS,
  ROLES,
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
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  LayoutGrid,
  List,
  X,
} from 'lucide-react';
import {
  ApiClientError,
  apiRequest,
  formatIstDateLabel,
  formatIstDateTime,
  todayIstIso,
} from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { LearnerSelfBookModal } from '../components/LearnerSelfBookModal';
import { Modal } from '../components/Modal';
import { SideDrawer } from '../components/SideDrawer';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

const HOURS = Array.from({ length: 14 }, (_, i) => i + 6); // 06:00 → 19:00

const QUICK_TOPICS = [
  'Steering',
  'Clutch & Bite',
  'Gear Shifts',
  'Braking',
  'Parking',
  'Hill Start',
  'Reversing',
  'Traffic Signals',
  'Road Safety',
];

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getIstHour(iso: string): number {
  const part = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(new Date(iso));
  const h = Number(part);
  return h === 24 ? 0 : h;
}

function getIstTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

function getCurrentIstMinutes(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (h === 24 ? 0 : h) * 60 + m;
}

function toneForStatus(status: LessonStatus) {
  if (status === 'COMPLETED') return 'success' as const;
  if (status === 'CANCELLED') return 'neutral' as const;
  if (status === 'NO_SHOW' || status === 'DISRUPTED') return 'warning' as const;
  return 'info' as const;
}

export function SchedulePage() {
  const { session, hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.LESSON_READ);
  const canBook = hasPermission(PERMISSIONS.LESSON_SCHEDULE);
  const isLearnerSelfBooker =
    Boolean(session?.user.roles.includes(ROLES.LEARNER)) && !canBook;
  const canReschedule = hasPermission(PERMISSIONS.LESSON_RESCHEDULE);
  const canCancel = hasPermission(PERMISSIONS.LESSON_CANCEL);
  const canRecord = hasPermission(PERMISSIONS.ATTENDANCE_RECORD);
  const canOverride = hasPermission(PERMISSIONS.ATTENDANCE_OVERRIDE);
  const canReadInstructors = hasPermission(PERMISSIONS.INSTRUCTOR_READ);

  const today = todayIstIso();
  const [dateFilter, setDateFilter] = useState(today);
  const [statusFilter, setStatusFilter] = useState('');
  const [instructorFilter, setInstructorFilter] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'agenda'>('grid');
  const [lessons, setLessons] = useState<LessonDTO[]>([]);
  const [instructors, setInstructors] = useState<InstructorDTO[]>([]);
  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [nowMinutes, setNowMinutes] = useState(() => getCurrentIstMinutes());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Booking SideDrawer (staff) / Modal (learner self-booking)
  const [showBook, setShowBook] = useState(false);
  const [showSelfBook, setShowSelfBook] = useState(false);
  const [learners, setLearners] = useState<LearnerDTO[]>([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [learnerEnrolments, setLearnerEnrolments] = useState<LearnerDetailDTO['enrolments']>([]);
  const [enrolmentId, setEnrolmentId] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [dateInput, setDateInput] = useState(today);
  const [timeInput, setTimeInput] = useState('09:00');
  const [preferredInstructorNote, setPreferredInstructorNote] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Lesson Detail / Reschedule SideDrawer
  const [selectedLesson, setSelectedLesson] = useState<LessonDTO | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(today);
  const [rescheduleTime, setRescheduleTime] = useState('09:00');
  const [rescheduleInstId, setRescheduleInstId] = useState('');
  const [rescheduleVehId, setRescheduleVehId] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  // Cancel modal (explicit <3h consequence)
  const [cancelTarget, setCancelTarget] = useState<LessonDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Tap-first Lesson Record SideDrawer (Slice 5!)
  const [recordTarget, setRecordTarget] = useState<LessonDTO | null>(null);
  const [existingRecord, setExistingRecord] = useState<LessonRecordDTO | null>(null);
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('PRESENT');
  const [outcome, setOutcome] = useState<LessonOutcome>('COMPLETED');
  const [elapsedMinutes, setElapsedMinutes] = useState('');
  const [topicsPractised, setTopicsPractised] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [skillRatings, setSkillRatings] = useState<Partial<Record<SkillCode, number>>>({});
  const [overrideReason, setOverrideReason] = useState('');
  const [recordBusy, setRecordBusy] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMinutes(getCurrentIstMinutes()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const loadSchedule = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: '1',
        pageSize: '100',
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(instructorFilter ? { instructorId: instructorFilter } : {}),
      });
      const [lessonRes, instRes, vehRes] = await Promise.all([
        apiRequest<PaginatedResponse<LessonDTO>>(`/lessons?${qs.toString()}`),
        canReadInstructors
          ? apiRequest<{ data: InstructorDTO[] }>('/instructors').catch(() => ({ data: [] as InstructorDTO[] }))
          : Promise.resolve({ data: [] as InstructorDTO[] }),
        hasPermission(PERMISSIONS.VEHICLE_READ)
          ? apiRequest<{ data: VehicleDTO[] }>('/vehicles').catch(() => ({ data: [] as VehicleDTO[] }))
          : Promise.resolve({ data: [] as VehicleDTO[] }),
      ]);
      setLessons(lessonRes.data);
      setInstructors(instRes.data.filter((i) => i.isActive));
      setVehicles(vehRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load schedule.');
    } finally {
      setLoading(false);
    }
  }, [canRead, canReadInstructors, dateFilter, hasPermission, instructorFilter, statusFilter]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  // Deep-link from Learner Home (/schedule?book=1)
  useEffect(() => {
    if (!isLearnerSelfBooker) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('book') === '1') {
      setShowSelfBook(true);
      window.history.replaceState({}, '', '/schedule');
    }
  }, [isLearnerSelfBooker]);

  // Deep-link from Instructor "Start lesson" CTA (/schedule?lessonId=<id>&record=1)
  useEffect(() => {
    if (lessons.length === 0 || recordTarget) return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('lessonId');
    const wantRecord = params.get('record') === '1';
    if (!targetId) return;
    const match = lessons.find((l) => l.id === targetId);
    if (!match) return;
    if (wantRecord && canRecord) {
      void openRecordDrawer(match);
    } else {
      openLessonDrawer(match);
    }
    window.history.replaceState({}, '', '/schedule');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessons]);

  const openBookDrawer = async (prefillInstId?: string, prefillHour?: number) => {
    setSelectedLesson(null);
    setRecordTarget(null);
    setFormError(null);
    setDateInput(dateFilter || todayIstIso());
    if (prefillHour !== undefined) {
      setTimeInput(`${String(prefillHour).padStart(2, '0')}:00`);
    }
    setShowBook(true);
    try {
      const [lr, inst, veh] = await Promise.all([
        apiRequest<PaginatedResponse<LearnerDTO>>('/learners?pageSize=100'),
        apiRequest<{ data: InstructorDTO[] }>('/instructors'),
        apiRequest<{ data: VehicleDTO[] }>('/vehicles'),
      ]);
      const activeInst = inst.data.filter((i) => i.isActive && i.employmentStatus === 'ACTIVE');
      const availVeh = veh.data.filter((v) => v.status === 'AVAILABLE' || v.status === 'ASSIGNED');
      setLearners(lr.data);
      setInstructors(activeInst);
      setVehicles(veh.data);
      setInstructorId(prefillInstId ?? activeInst[0]?.id ?? '');
      setVehicleId(availVeh[0]?.id ?? '');
      if (lr.data[0] && !selectedLearnerId) {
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

  const openLessonDrawer = (lesson: LessonDTO) => {
    setShowBook(false);
    setRecordTarget(null);
    setRescheduleError(null);
    setSelectedLesson(lesson);
    const localDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(lesson.startsAt));
    const localParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(lesson.startsAt));
    setRescheduleDate(localDate);
    setRescheduleTime(localParts.replace('24:', '00:'));
    setRescheduleInstId(lesson.instructorId);
    setRescheduleVehId(lesson.vehicleId);
    setRescheduleReason('');
  };

  const openRecordDrawer = async (lesson: LessonDTO) => {
    setShowBook(false);
    setSelectedLesson(null);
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
    setPrivateNotes('');
    setDraftSavedAt(null);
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
        setPrivateNotes(res.data.privateNotes ?? '');
        setNextSteps(res.data.nextSteps ?? '');
        const map: Partial<Record<SkillCode, number>> = {};
        for (const s of res.data.skills) map[s.skillCode] = s.rating;
        setSkillRatings(map);
        return;
      }
    } catch {
      // Allow filling new form or restoring local draft if offline
    }

    // LES-07: Restore local unsaved draft when offline or reopened before submit
    try {
      const rawDraft = window.localStorage.getItem(`fg_lesson_draft:${lesson.id}`);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as {
          attendanceStatus?: AttendanceStatus;
          outcome?: LessonOutcome;
          topicsPractised?: string;
          recordNotes?: string;
          privateNotes?: string;
          nextSteps?: string;
          skillRatings?: Partial<Record<SkillCode, number>>;
          savedAt?: string;
        };
        if (draft.attendanceStatus) setAttendanceStatus(draft.attendanceStatus);
        if (draft.outcome) setOutcome(draft.outcome);
        if (draft.topicsPractised !== undefined) setTopicsPractised(draft.topicsPractised);
        if (draft.recordNotes !== undefined) setRecordNotes(draft.recordNotes);
        if (draft.privateNotes !== undefined) setPrivateNotes(draft.privateNotes);
        if (draft.nextSteps !== undefined) setNextSteps(draft.nextSteps);
        if (draft.skillRatings) setSkillRatings(draft.skillRatings);
        if (draft.savedAt) setDraftSavedAt(draft.savedAt);
      }
    } catch {
      // Ignore corrupt localStorage draft
    }
  };

  // LES-07: Autosave lesson notes draft locally until submitted to server
  useEffect(() => {
    if (!recordTarget || existingRecord) return;
    const hasContent =
      Boolean(topicsPractised.trim()) ||
      Boolean(recordNotes.trim()) ||
      Boolean(privateNotes.trim()) ||
      Boolean(nextSteps.trim()) ||
      Object.keys(skillRatings).length > 0;
    if (!hasContent) return;
    const timer = window.setTimeout(() => {
      try {
        const savedAt = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        window.localStorage.setItem(
          `fg_lesson_draft:${recordTarget.id}`,
          JSON.stringify({
            attendanceStatus,
            outcome,
            topicsPractised,
            recordNotes,
            privateNotes,
            nextSteps,
            skillRatings,
            savedAt,
          }),
        );
        setDraftSavedAt(savedAt);
      } catch {
        // Ignore storage quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    recordTarget,
    existingRecord,
    attendanceStatus,
    outcome,
    topicsPractised,
    recordNotes,
    privateNotes,
    nextSteps,
    skillRatings,
  ]);

  const toggleTopicChip = (topic: string) => {
    const current = topicsPractised
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const exists = current.some((t) => t.toLowerCase() === topic.toLowerCase());
    const next = exists
      ? current.filter((t) => t.toLowerCase() !== topic.toLowerCase())
      : [...current, topic];
    setTopicsPractised(next.join(', '));
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (vehicleFilter && l.vehicleId !== vehicleFilter) return false;
      if (categoryFilter && l.vehicleCategory !== categoryFilter) return false;
      return true;
    });
  }, [lessons, vehicleFilter, categoryFilter]);

  const hasActiveFilters = Boolean(statusFilter || instructorFilter || vehicleFilter || categoryFilter);

  const clearFilters = () => {
    setStatusFilter('');
    setInstructorFilter('');
    setVehicleFilter('');
    setCategoryFilter('');
  };

  // Show rows for active instructors + any instructor present in loaded lessons, respecting instructor/category filters
  const gridInstructors = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; categories: string; rawCategories: string[] }>();
    for (const i of instructors) {
      byId.set(i.id, {
        id: i.id,
        name: i.fullName,
        categories: i.vehicleCategories.join(', ').replace(/_/g, '-'),
        rawCategories: i.vehicleCategories,
      });
    }
    for (const l of filteredLessons) {
      if (!byId.has(l.instructorId)) {
        byId.set(l.instructorId, {
          id: l.instructorId,
          name: l.instructorName,
          categories: l.vehicleCategory.replace(/_/g, '-'),
          rawCategories: [l.vehicleCategory],
        });
      }
    }
    return Array.from(byId.values()).filter((inst) => {
      if (instructorFilter && inst.id !== instructorFilter) return false;
      if (categoryFilter && inst.rawCategories.length > 0 && !inst.rawCategories.includes(categoryFilter)) {
        return false;
      }
      return true;
    });
  }, [instructors, filteredLessons, instructorFilter, categoryFilter]);

  const formatHourHeader = (h: number) => {
    const label12 = h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
    const sub = `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`;
    return { label12, sub };
  };

  const renderGridStatusMeta = (status: LessonStatus) => {
    if (status === 'COMPLETED') {
      return { cls: 'completed', label: 'Completed', Icon: CheckCircle2 };
    }
    if (status === 'CANCELLED') {
      return { cls: 'cancelled', label: 'Cancelled', Icon: Ban };
    }
    if (status === 'NO_SHOW' || status === 'DISRUPTED') {
      return {
        cls: 'warning',
        label: status === 'NO_SHOW' ? 'No-show' : 'Disrupted',
        Icon: AlertTriangle,
      };
    }
    return {
      cls: 'scheduled',
      label: status === 'IN_PROGRESS' ? 'In progress' : status === 'CONFIRMED' ? 'Confirmed' : 'Scheduled',
      Icon: Clock,
    };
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
      await apiRequest('/lessons', {
        method: 'POST',
        body: {
          enrolmentId,
          instructorId,
          vehicleId,
          entitlementType: 'PRACTICAL',
          startsAt: `${dateInput}T${timeInput}:00+05:30`,
          ...(preferredInstructorNote.trim()
            ? { preferredInstructorNote: preferredInstructorNote.trim() }
            : {}),
        },
      });
      setShowBook(false);
      setPreferredInstructorNote('');
      pushToast('success', 'Lesson booked. Double-booking conflict check passed.');
      setFeedback('Lesson booked. 0 sessions deducted on booking.');
      await loadSchedule();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Booking failed. Check slot availability.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLesson) return;
    setRescheduleBusy(true);
    setRescheduleError(null);
    try {
      await apiRequest(`/lessons/${selectedLesson.id}/reschedule`, {
        method: 'POST',
        body: {
          startsAt: `${rescheduleDate}T${rescheduleTime}:00+05:30`,
          instructorId: rescheduleInstId || selectedLesson.instructorId,
          vehicleId: rescheduleVehId || selectedLesson.vehicleId,
          reason: rescheduleReason.trim(),
        },
      });
      setSelectedLesson(null);
      pushToast('success', 'Lesson rescheduled. History preserved.');
      await loadSchedule();
    } catch (err) {
      setRescheduleError(
        err instanceof ApiClientError ? err.message : 'Reschedule failed. Check resource conflicts.',
      );
    } finally {
      setRescheduleBusy(false);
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
          ...(privateNotes.trim() ? { privateNotes: privateNotes.trim() } : {}),
          ...(nextSteps.trim() ? { nextSteps: nextSteps.trim() } : {}),
          skills,
          ...(existingRecord ? { overrideReason: overrideReason.trim() } : {}),
        },
      });
      try {
        window.localStorage.removeItem(`fg_lesson_draft:${recordTarget.id}`);
      } catch {
        // Ignore
      }
      setDraftSavedAt(null);
      setRecordTarget(null);
      const msg =
        outcome === 'COMPLETED'
          ? 'Lesson completed. 1 practical session deducted once.'
          : `Lesson recorded as ${outcome.replace(/_/g, ' ')}. No session auto-consumed (policy pending).`;
      pushToast('success', msg);
      setFeedback(msg);
      await loadSchedule();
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
    try {
      const res = await apiRequest<{ data: { late: boolean; sessionConsumed: boolean } }>(
        `/lessons/${cancelTarget.id}/cancel`,
        { method: 'POST', body: { reason: cancelReason.trim() } },
      );
      setCancelTarget(null);
      setSelectedLesson(null);
      setCancelReason('');
      const msg = res.data.sessionConsumed
        ? 'Lesson cancelled (< 3h notice): 1 session consumed.'
        : 'Lesson cancelled (≥ 3h notice): 0 sessions consumed; slot released.';
      pushToast(res.data.sessionConsumed ? 'info' : 'success', msg);
      setFeedback(msg);
      await loadSchedule();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not cancel lesson.');
    }
  };

  const isLatePreview = (lesson: LessonDTO) =>
    new Date(lesson.startsAt).getTime() - Date.now() < 3 * 60 * 60 * 1000;

  // Current time vertical line position inside [06:00, 20:00] (14 hours)
  const showNowLine = dateFilter === today && nowMinutes >= 360 && nowMinutes <= 1200;
  const nowPct = showNowLine ? ((nowMinutes - 360) / (14 * 60)) * 100 : 0;

  return (
    <div>
      <PageHeader
        kicker="Dispatch · Schedule"
        title="Schedule"
        subtitle="6:00 AM–8:00 PM IST. Click any free slot to book or any lesson to reschedule, record, or cancel."
        actions={
          canBook ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => void openBookDrawer()}
            >
              <CalendarPlus size={16} aria-hidden="true" />
              <span>Book lesson</span>
            </button>
          ) : isLearnerSelfBooker ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => setShowSelfBook(true)}
            >
              <CalendarPlus size={16} aria-hidden="true" />
              <span>Book lesson</span>
            </button>
          ) : undefined
        }
      />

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

      {/* Dispatch Controls Bar */}
      <div className="fg-toolbar" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="fg-btn fg-btn-icon"
            aria-label="Previous day"
            onClick={() => setDateFilter((d) => shiftIsoDate(d || todayIstIso(), -1))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <input
            type="date"
            aria-label="Schedule date"
            className="fg-input"
            style={{ width: 158 }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
          <button
            type="button"
            className="fg-btn fg-btn-icon"
            aria-label="Next day"
            onClick={() => setDateFilter((d) => shiftIsoDate(d || todayIstIso(), 1))}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="fg-btn"
            onClick={() => setDateFilter(todayIstIso())}
          >
            Today
          </button>
          <select
            className="fg-select"
            style={{ width: 150 }}
            aria-label="Filter by lesson status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {LESSON_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          {instructors.length > 0 && (
            <select
              className="fg-select"
              style={{ width: 170 }}
              aria-label="Filter by instructor"
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
            >
              <option value="">All instructors</option>
              {instructors.map((inst) => (
                <option key={inst.id} value={inst.id}>{inst.fullName}</option>
              ))}
            </select>
          )}
          {vehicles.length > 0 && (
            <select
              className="fg-select"
              style={{ width: 164 }}
              aria-label="Filter by vehicle"
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
            >
              <option value="">All vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.registrationNumber}</option>
              ))}
            </select>
          )}
          <select
            className="fg-select"
            style={{ width: 154 }}
            aria-label="Filter by course type"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All course types</option>
            <option value="CAR">Car</option>
            <option value="TWO_WHEELER">Two-Wheeler</option>
          </select>
          {hasActiveFilters && (
            <button type="button" className="fg-btn fg-btn-ghost" onClick={clearFilters}>
              <X size={14} aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="fg-chip-row" role="group" aria-label="Schedule view mode">
          <button
            type="button"
            className={`fg-chip${viewMode === 'grid' ? ' active' : ''}`}
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid size={14} aria-hidden="true" />
            <span>Dispatch grid</span>
          </button>
          <button
            type="button"
            className={`fg-chip${viewMode === 'agenda' ? ' active' : ''}`}
            aria-pressed={viewMode === 'agenda'}
            onClick={() => setViewMode('agenda')}
          >
            <List size={14} aria-hidden="true" />
            <span>Agenda</span>
          </button>
        </div>
      </div>

      {/* Operating hours & status legend */}
      <div className="fg-schedule-legend" aria-label="Operating hours and booking legend">
        <div className="fg-tnum">
          <strong style={{ color: 'var(--fg-text)' }}>{formatIstDateLabel(dateFilter)}</strong>
          {' · '}
          <span>Operating hours: 6:00 AM–8:00 PM IST</span>
          {' · '}
          <span>
            {filteredLessons.length}
            {filteredLessons.length !== lessons.length ? ` of ${lessons.length}` : ''} lesson
            {filteredLessons.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="fg-legend-items">
          <span className="fg-legend-item"><span className="fg-legend-swatch scheduled" />Scheduled</span>
          <span className="fg-legend-item"><span className="fg-legend-swatch completed" />Completed</span>
          <span className="fg-legend-item"><span className="fg-legend-swatch warning" />Attention</span>
          <span className="fg-legend-item"><span className="fg-legend-swatch cancelled" />Cancelled</span>
          <span className="fg-legend-item"><span className="fg-legend-swatch free" />Free slot</span>
        </div>
      </div>

      {loading ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : (
        <>
          {/* Desktop Dispatch Grid (mutually exclusive with Agenda on desktop) */}
          {viewMode === 'grid' && gridInstructors.length > 0 && (
            <div className="fg-grid-wrap fg-desktop-only-grid">
              <div className="fg-dispatch-grid">
                <div className="fg-dispatch-head-row">
                  <div className="fg-dispatch-sticky">Instructor</div>
                  {HOURS.map((h) => {
                    const { label12, sub } = formatHourHeader(h);
                    return (
                      <div key={h} className="fg-dispatch-hour-head">
                        <span>{label12}</span>
                        <span className="fg-dispatch-hour-sub">{sub}</span>
                      </div>
                    );
                  })}
                  {showNowLine && (
                    <div
                      className="fg-now-line"
                      style={{ left: `calc(200px + (100% - 200px) * ${nowPct / 100})` }}
                    >
                      <span className="fg-now-pill">NOW</span>
                    </div>
                  )}
                </div>

                {gridInstructors.map((inst) => (
                  <div key={inst.id} className="fg-dispatch-inst-row">
                    <div className="fg-dispatch-sticky">
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{inst.name}</div>
                      {inst.categories && (
                        <div className="fg-small fg-muted">{inst.categories}</div>
                      )}
                    </div>
                    {HOURS.map((h) => {
                      const slotLessons = filteredLessons.filter(
                        (l) => l.instructorId === inst.id && getIstHour(l.startsAt) === h,
                      );
                      const isPastHour =
                        dateFilter < today || (dateFilter === today && (h + 1) * 60 <= nowMinutes);
                      return (
                        <div
                          key={h}
                          className={`fg-dispatch-cell${isPastHour ? ' is-past' : ''}`}
                        >
                          {slotLessons.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, width: '100%' }}>
                              {slotLessons.map((l) => {
                                const meta = renderGridStatusMeta(l.status);
                                const StatusIcon = meta.Icon;
                                return (
                                  <button
                                    key={l.id}
                                    type="button"
                                    className={`fg-dispatch-block ${meta.cls}`}
                                    aria-label={`${l.learnerName}, ${getIstTimeLabel(l.startsAt)} to ${getIstTimeLabel(l.endsAt)}, ${l.vehicleRegistration}, ${meta.label}`}
                                    onClick={() => openLessonDrawer(l)}
                                  >
                                    <span className="fg-dispatch-block-title">
                                      {l.learnerName}
                                    </span>
                                    <span className="fg-dispatch-block-meta fg-tnum">
                                      {getIstTimeLabel(l.startsAt)}–{getIstTimeLabel(l.endsAt)}
                                    </span>
                                    <span className="fg-dispatch-block-meta fg-tnum">
                                      {l.vehicleRegistration}
                                    </span>
                                    <span className={`fg-dispatch-block-status ${meta.cls}`}>
                                      <StatusIcon size={11} aria-hidden="true" />
                                      <span>{meta.label}</span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : canBook && !isPastHour ? (
                            <button
                              type="button"
                              className="fg-dispatch-free"
                              aria-label={`Book ${inst.name} at ${formatHourHeader(h).label12}`}
                              onClick={() => void openBookDrawer(inst.id, h)}
                            >
                              + Book
                            </button>
                          ) : isPastHour ? (
                            <span
                              className="fg-small fg-muted"
                              style={{ margin: 'auto', fontSize: 10, opacity: 0.6 }}
                            >
                              Past
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                    {showNowLine && (
                      <div
                        className="fg-now-line"
                        style={{ left: `calc(200px + (100% - 200px) * ${nowPct / 100})` }}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Agenda list: sole view when viewMode === 'agenda' (or no grid rows), and mobile fallback (<834px) when grid mode is selected */}
          <div className={viewMode === 'grid' && gridInstructors.length > 0 ? 'fg-mobile-only-agenda' : ''}>
              {filteredLessons.length === 0 ? (
                <div className="fg-card">
                  <h2 className="fg-h3">
                    {hasActiveFilters ? 'No matching lessons' : 'No lessons scheduled'}
                  </h2>
                  <p className="fg-muted" style={{ marginBottom: hasActiveFilters ? 12 : 0 }}>
                    {hasActiveFilters
                      ? 'Adjust or clear your filters to see other lessons on this date.'
                      : canBook
                        ? `No bookings for ${formatIstDateLabel(dateFilter)}. Click Book lesson to schedule a slot.`
                        : `No lessons are assigned for ${formatIstDateLabel(dateFilter)}.`}
                  </p>
                  {hasActiveFilters && (
                    <button type="button" className="fg-btn" onClick={clearFilters}>
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="fg-agenda-list">
                  {filteredLessons.map((l) => {
                    const isActive =
                      l.status === 'SCHEDULED' || l.status === 'CONFIRMED' || l.status === 'IN_PROGRESS';
                    const cardTone =
                      l.status === 'COMPLETED'
                        ? 'is-completed'
                        : l.status === 'CANCELLED'
                          ? 'is-cancelled'
                          : l.status === 'NO_SHOW' || l.status === 'DISRUPTED'
                            ? 'is-warning'
                            : 'is-scheduled';
                    return (
                      <div key={l.id} className={`fg-agenda-card ${cardTone}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
                          <div>
                            <div className="fg-tnum" style={{ fontWeight: 700, fontSize: 15 }}>
                              {formatIstDateTime(l.startsAt)} – {getIstTimeLabel(l.endsAt)}
                            </div>
                            <div className="fg-small" style={{ marginTop: 2 }}>
                              <strong>{l.learnerName}</strong>{' '}
                              <span className="fg-muted">
                                ({l.learnerCode}) · {l.instructorName} · {l.vehicleRegistration} · {l.vehicleCategory.replace(/_/g, '-')}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <StatusBadge tone={toneForStatus(l.status)} label={l.status.replace(/_/g, ' ')} />
                            {l.sessionConsumed && (
                              <span className="fg-small fg-muted fg-tnum">1 session used</span>
                            )}
                          </div>
                        </div>
                        <div className="fg-row-actions">
                          {canRecord && l.status !== 'CANCELLED' && (isActive || canOverride) && (
                            <button
                              type="button"
                              className="fg-btn fg-btn-primary"
                              onClick={() => void openRecordDrawer(l)}
                            >
                              <ClipboardCheck size={15} aria-hidden="true" />
                              <span>{isActive ? 'Start / Record lesson' : 'Edit record'}</span>
                            </button>
                          )}
                          <button type="button" className="fg-btn" onClick={() => openLessonDrawer(l)}>
                            Details / Reschedule
                          </button>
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
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
        </>
      )}

      {/* Non-modal Booking SideDrawer (keeps calendar visible behind it!) */}
      {showBook && (
        <SideDrawer
          title="Book lesson"
          subtitle="Booking alone uses 0 sessions. DB constraints reject overlaps atomically."
          onClose={() => setShowBook(false)}
        >
          {formError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          <form onSubmit={(e) => void handleBook(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="bk-learner">Learner</label>
              <select
                id="bk-learner"
                className="fg-select"
                value={selectedLearnerId}
                onChange={(e) => void handleLearnerChange(e.target.value)}
              >
                <option value="">Select learner…</option>
                {learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} ({l.learnerCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="bk-enrolment">Active enrolment</label>
              <select
                id="bk-enrolment"
                className="fg-select"
                value={enrolmentId}
                onChange={(e) => setEnrolmentId(e.target.value)}
                required
              >
                <option value="">Select enrolment…</option>
                {learnerEnrolments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.courseNameSnapshot} ({enr.lessonDurationMinutesSnapshot} min)
                  </option>
                ))}
              </select>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="bk-inst">Instructor</label>
              <select
                id="bk-inst"
                className="fg-select"
                value={instructorId}
                onChange={(e) => setInstructorId(e.target.value)}
                required
              >
                <option value="">Select instructor…</option>
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.fullName} ({i.vehicleCategories.join(', ')})
                  </option>
                ))}
              </select>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="bk-veh">Vehicle</label>
              <select
                id="bk-veh"
                className="fg-select"
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                required
              >
                <option value="">Select vehicle…</option>
                {vehicles
                  .filter((v) => v.status === 'AVAILABLE' || v.status === 'ASSIGNED')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.makeModel}
                    </option>
                  ))}
              </select>
            </div>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-date">Date (IST)</label>
                <input id="bk-date" type="date" className="fg-input" value={dateInput} onChange={(e) => setDateInput(e.target.value)} required />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="bk-time">Start time</label>
                <input id="bk-time" type="time" className="fg-input" value={timeInput} onChange={(e) => setTimeInput(e.target.value)} required />
              </div>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="bk-pref">Instructor preference (optional — not guaranteed)</label>
              <select
                id="bk-pref"
                className="fg-select"
                value={preferredInstructorNote}
                onChange={(e) => setPreferredInstructorNote(e.target.value)}
              >
                <option value="">No preference</option>
                <option value="Woman instructor requested (preference, not guaranteed)">
                  Woman instructor requested
                </option>
              </select>
            </div>
            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="fg-btn" onClick={() => setShowBook(false)}>Cancel</button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={bookingBusy}>
                {bookingBusy ? 'Checking conflicts…' : 'Confirm booking'}
              </button>
            </div>
          </form>
        </SideDrawer>
      )}

      {/* Non-modal Lesson Detail & Reschedule SideDrawer */}
      {selectedLesson && (
        <SideDrawer
          title={selectedLesson.learnerName}
          subtitle={`${formatIstDateTime(selectedLesson.startsAt)} · ${selectedLesson.vehicleRegistration}`}
          onClose={() => setSelectedLesson(null)}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <StatusBadge tone={toneForStatus(selectedLesson.status)} label={selectedLesson.status} />
            {selectedLesson.sessionConsumed && (
              <StatusBadge tone="warning" label="1 session used" />
            )}
          </div>

            <div className="fg-small" style={{ marginBottom: 16 }}>
              <div><strong>Instructor:</strong> {selectedLesson.instructorName}</div>
              <div><strong>Vehicle:</strong> {selectedLesson.vehicleRegistration} ({selectedLesson.vehicleCategory})</div>
              {selectedLesson.preferredInstructorNote && (
                <div><strong>Preference:</strong> {selectedLesson.preferredInstructorNote}</div>
              )}
            <div><strong>Learner code:</strong> {selectedLesson.learnerCode}</div>
          </div>

          {canRecord && selectedLesson.status !== 'CANCELLED' && (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              style={{ width: '100%', marginBottom: 12 }}
              onClick={() => void openRecordDrawer(selectedLesson)}
            >
              <ClipboardCheck size={16} aria-hidden="true" />
              <span>Start / Record lesson notes</span>
            </button>
          )}

          {canReschedule &&
            (selectedLesson.status === 'SCHEDULED' || selectedLesson.status === 'CONFIRMED') && (
              <form
                onSubmit={(e) => void handleReschedule(e)}
                style={{ paddingTop: 14, borderTop: '1px solid var(--fg-border)' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 className="fg-h3">Reschedule / Reassign</h3>
                  <span className="fg-small fg-muted">Late policy pending</span>
                </div>
                {rescheduleError && (
                  <div className="fg-alert fg-alert-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{rescheduleError}</span>
                  </div>
                )}
                <div className="fg-form-grid-2">
                  <div className="fg-field">
                    <label className="fg-label" htmlFor="rs-date">Date</label>
                    <input id="rs-date" type="date" className="fg-input" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} required />
                  </div>
                  <div className="fg-field">
                    <label className="fg-label" htmlFor="rs-time">Time</label>
                    <input id="rs-time" type="time" className="fg-input" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} required />
                  </div>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rs-inst">Instructor</label>
                  <select id="rs-inst" className="fg-select" value={rescheduleInstId} onChange={(e) => setRescheduleInstId(e.target.value)}>
                    {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
                  </select>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rs-veh">Vehicle</label>
                  <select id="rs-veh" className="fg-select" value={rescheduleVehId} onChange={(e) => setRescheduleVehId(e.target.value)}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} ({v.status})</option>)}
                  </select>
                </div>
                <div className="fg-field">
                  <label className="fg-label" htmlFor="rs-reason">Reason (required)</label>
                  <input id="rs-reason" className="fg-input" required placeholder="e.g., Learner request / vehicle swap" value={rescheduleReason} onChange={(e) => setRescheduleReason(e.target.value)} />
                </div>
                <button type="submit" className="fg-btn" style={{ width: '100%' }} disabled={rescheduleBusy}>
                  {rescheduleBusy ? 'Saving…' : 'Save reschedule'}
                </button>
              </form>
            )}

          {canCancel &&
            (selectedLesson.status === 'SCHEDULED' || selectedLesson.status === 'CONFIRMED') && (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--fg-border)' }}>
                <button
                  type="button"
                  className="fg-btn fg-btn-danger"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setCancelTarget(selectedLesson);
                    setCancelReason('');
                  }}
                >
                  Cancel lesson
                </button>
              </div>
            )}
        </SideDrawer>
      )}

      {/* Slice 5: Tap-First Lesson Record SideDrawer */}
      {recordTarget && (
        <SideDrawer
          title={`Lesson — ${recordTarget.learnerName}`}
          subtitle="Tap topics and skill pills. Scale 1–5 (Policy pending)."
          onClose={() => setRecordTarget(null)}
          modal
        >
          {recordError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{recordError}</span>
            </div>
          )}
          <form onSubmit={(e) => void handleSaveRecord(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="fg-form-grid-2">
              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-att">Attendance</label>
                <select id="rec-att" className="fg-select" value={attendanceStatus} onChange={(e) => setAttendanceStatus(e.target.value as AttendanceStatus)}>
                  {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-out">Outcome</label>
                <select id="rec-out" className="fg-select" value={outcome} onChange={(e) => setOutcome(e.target.value as LessonOutcome)}>
                  {LESSON_OUTCOMES.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
            </div>

            {outcome !== 'COMPLETED' && (
              <div className="fg-late-callout">
                {outcome === 'NO_SHOW' ? 'No-show' : 'Disrupted'} consumption policy is pending — no session will be auto-deducted.
              </div>
            )}

            <div>
              <div className="fg-label" style={{ marginBottom: 8 }}>Quick topics (tap to toggle)</div>
              <div className="fg-chip-row">
                {QUICK_TOPICS.map((topic) => {
                  const active = topicsPractised
                    .toLowerCase()
                    .split(',')
                    .map((t) => t.trim())
                    .includes(topic.toLowerCase());
                  return (
                    <button
                      key={topic}
                      type="button"
                      className={`fg-chip${active ? ' active' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleTopicChip(topic)}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>

            {draftSavedAt && !existingRecord && (
              <div className="fg-alert fg-alert-info" role="status" style={{ marginBottom: 10 }}>
                <span>Draft saved locally at {draftSavedAt} — not yet saved to server.</span>
              </div>
            )}

            <div>
              <div className="fg-label" style={{ marginBottom: 8 }}>
                Skill ratings <span className="fg-small fg-muted">(Policy pending 1–5)</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {SKILL_CODES.filter((code) =>
                  recordTarget.vehicleCategory === 'TWO_WHEELER'
                    ? code !== 'CLUTCH_CONTROL' && code !== 'GEAR_SHIFTING'
                    : true,
                ).map((code) => (
                  <div key={code} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="fg-small" style={{ fontWeight: 600 }}>{SKILL_LABELS[code]}</span>
                    <div className="fg-rate-row">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          className={`fg-rate-pill${skillRatings[code] === score ? ' active' : ''}`}
                          aria-pressed={skillRatings[code] === score}
                          onClick={() =>
                            setSkillRatings((prev) => ({
                              ...prev,
                              [code]: prev[code] === score ? undefined : score,
                            }))
                          }
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="fg-field">
              <label className="fg-label" htmlFor="rec-notes">Learner-visible notes (optional)</label>
              <input id="rec-notes" className="fg-input" value={recordNotes} onChange={(e) => setRecordNotes(e.target.value)} />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="rec-private">Private instructor notes (hidden from learner &amp; parent)</label>
              <input id="rec-private" className="fg-input" value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="rec-next">Recommended next steps (optional)</label>
              <input id="rec-next" className="fg-input" value={nextSteps} onChange={(e) => setNextSteps(e.target.value)} />
            </div>
            {existingRecord && (
              <div className="fg-field">
                <label className="fg-label" htmlFor="rec-override">Override reason (required)</label>
                <input id="rec-override" className="fg-input" required minLength={3} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
              </div>
            )}

            <div className="fg-row-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="fg-btn" onClick={() => setRecordTarget(null)}>Cancel</button>
              <button type="submit" className="fg-btn fg-btn-primary" disabled={recordBusy}>
                {recordBusy ? 'Saving…' : existingRecord ? 'Save override' : 'Complete & save'}
              </button>
            </div>
          </form>
        </SideDrawer>
      )}

      {/* Cancel Modal with Explicit < 3h Amber/Dark-Text Consequence */}
      {cancelTarget && (
        <Modal
          title="Cancel lesson?"
          onClose={() => setCancelTarget(null)}
          ariaLabelledBy="cnl-title"
        >
          {isLatePreview(cancelTarget) ? (
            <div className="fg-late-callout" role="alert">
              Late cancellation (&lt; 3 hours before start): 1 practical session WILL be consumed.
            </div>
          ) : (
            <div className="fg-early-callout" role="status">
              Early cancellation (≥ 3 hours before start): 0 sessions consumed and the slot is released.
            </div>
          )}
          <form onSubmit={(e) => void handleCancel(e)}>
            <div className="fg-field">
              <label className="fg-label" htmlFor="cnl-reason">Reason (required)</label>
              <input
                id="cnl-reason"
                className="fg-input"
                required
                minLength={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="fg-btn" onClick={() => setCancelTarget(null)}>Keep lesson</button>
              <button type="submit" className="fg-btn fg-btn-danger">Confirm cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {showSelfBook && (
        <LearnerSelfBookModal
          onClose={() => setShowSelfBook(false)}
          onBooked={(msg) => {
            setShowSelfBook(false);
            setFeedback(msg);
            pushToast('success', msg);
            void loadSchedule();
          }}
        />
      )}
    </div>
  );
}
