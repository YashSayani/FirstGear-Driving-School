import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { SelfBookingOptionsDTO } from '@firstgear/shared';
import { AlertCircle, AlertTriangle, CalendarCheck2 } from 'lucide-react';
import { ApiClientError, apiRequest, todayIstIso } from '../api/client';
import { Modal } from './Modal';

interface LearnerSelfBookModalProps {
  onClose: () => void;
  onBooked: (message: string) => void;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function minutesToHhmm(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function LearnerSelfBookModal({ onClose, onBooked }: LearnerSelfBookModalProps) {
  const today = todayIstIso();
  const [date, setDate] = useState(today);
  const [options, setOptions] = useState<SelfBookingOptionsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [enrolmentId, setEnrolmentId] = useState('');
  const [entitlementType, setEntitlementType] = useState<'PRACTICAL' | 'THEORY' | 'SIMULATOR'>('PRACTICAL');
  const [instructorId, setInstructorId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [preferredInstructorNote, setPreferredInstructorNote] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadOptions = useCallback(async (targetDate: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{ data: SelfBookingOptionsDTO }>(
        `/scheduling/self-booking-options?date=${encodeURIComponent(targetDate)}`,
      );
      setOptions(res.data);
      setEnrolmentId((prev) =>
        prev && res.data.enrolments.some((e) => e.id === prev)
          ? prev
          : (res.data.enrolments[0]?.id ?? ''),
      );
    } catch (err) {
      setLoadError(err instanceof ApiClientError ? err.message : 'Unable to load available slots.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions(date);
  }, [date, loadOptions]);

  const selectedEnrolment = useMemo(
    () => options?.enrolments.find((e) => e.id === enrolmentId) ?? null,
    [options, enrolmentId],
  );

  const selectedBalance = useMemo(() => {
    if (!selectedEnrolment) return 0;
    return (
      selectedEnrolment.balances.find((b) => b.entitlementType === entitlementType)?.remaining ?? 0
    );
  }, [selectedEnrolment, entitlementType]);

  const qualifiedInstructors = useMemo(() => {
    if (!options || !selectedEnrolment) return [];
    return options.instructors.filter((i) =>
      i.vehicleCategories.includes(selectedEnrolment.vehicleCategory),
    );
  }, [options, selectedEnrolment]);

  const matchingVehicles = useMemo(() => {
    if (!options || !selectedEnrolment) return [];
    return options.vehicles.filter((v) => v.vehicleCategory === selectedEnrolment.vehicleCategory);
  }, [options, selectedEnrolment]);

  useEffect(() => {
    setInstructorId((prev) =>
      prev && qualifiedInstructors.some((i) => i.id === prev)
        ? prev
        : (qualifiedInstructors[0]?.id ?? ''),
    );
  }, [qualifiedInstructors]);

  useEffect(() => {
    setVehicleId((prev) =>
      prev && matchingVehicles.some((v) => v.id === prev)
        ? prev
        : (matchingVehicles[0]?.id ?? ''),
    );
  }, [matchingVehicles]);

  const holidayForDate = useMemo(
    () => options?.holidays.find((h) => h.date === date) ?? null,
    [options, date],
  );

  const timeSlots = useMemo(() => {
    if (!options || !selectedEnrolment || !instructorId || !vehicleId || holidayForDate) return [];
    const startMin = hhmmToMinutes(options.operatingHours.start);
    const endMin = hhmmToMinutes(options.operatingHours.end);
    const durationMin = selectedEnrolment.lessonDurationMinutes;
    const bufferMs = options.pickupTravelBufferMinutes * 60_000;
    const inst = qualifiedInstructors.find((i) => i.id === instructorId);
    const dayOfWeek = new Date(`${date}T12:00:00+05:30`).getUTCDay();
    const nowMs = Date.now();

    const slots: Array<{ value: string; label: string; reason: string | null }> = [];
    for (let m = startMin; m + durationMin <= endMin; m += 30) {
      const value = minutesToHhmm(m);
      const slotStart = new Date(`${date}T${value}:00+05:30`);
      const slotEnd = new Date(slotStart.getTime() + durationMin * 60_000);
      let reason: string | null = null;

      if (slotStart.getTime() <= nowMs) {
        reason = 'Past';
      } else if (inst && inst.availability.length > 0) {
        const endHhmm = minutesToHhmm(m + durationMin);
        const withinShift = inst.availability.some(
          (rule) =>
            rule.dayOfWeek === dayOfWeek && value >= rule.startTime && endHhmm <= rule.endTime,
        );
        if (!withinShift) reason = 'Off shift';
      }

      if (!reason) {
        const conflict = options.busySlots.some((b) => {
          if (b.instructorId !== instructorId && b.vehicleId !== vehicleId) return false;
          const bStart = new Date(b.startsAt).getTime() - bufferMs;
          const bEnd = new Date(b.endsAt).getTime() + bufferMs;
          return slotStart.getTime() < bEnd && slotEnd.getTime() > bStart;
        });
        if (conflict) reason = 'Booked';
      }

      slots.push({
        value,
        label: `${value}–${minutesToHhmm(m + durationMin)}`,
        reason,
      });
    }
    return slots;
  }, [options, selectedEnrolment, instructorId, vehicleId, holidayForDate, qualifiedInstructors, date]);

  useEffect(() => {
    const valid = timeSlots.some((s) => s.value === timeSlot && !s.reason);
    if (!valid) {
      const firstOpen = timeSlots.find((s) => !s.reason);
      setTimeSlot(firstOpen?.value ?? '');
    }
  }, [timeSlots, timeSlot]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!selectedEnrolment) {
      setFormError('No active course enrolment found.');
      return;
    }
    if (selectedBalance <= 0) {
      setFormError(`No remaining ${entitlementType.toLowerCase()} sessions on this enrolment.`);
      return;
    }
    if (!instructorId || !vehicleId) {
      setFormError('Select an instructor and vehicle.');
      return;
    }
    if (!timeSlot) {
      setFormError('Select an available time slot.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/lessons/self', {
        method: 'POST',
        body: {
          enrolmentId: selectedEnrolment.id,
          instructorId,
          vehicleId,
          entitlementType,
          startsAt: `${date}T${timeSlot}:00+05:30`,
          ...(pickupAddress.trim() ? { pickupAddress: pickupAddress.trim() } : {}),
          ...(preferredInstructorNote.trim()
            ? { preferredInstructorNote: preferredInstructorNote.trim() }
            : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      onBooked(`Lesson booked for ${date} at ${timeSlot} IST. No session deducted yet.`);
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'Unable to book this slot.';
      setFormError(message);
      if (err instanceof ApiClientError && err.status === 409) {
        void loadOptions(date);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Book a lesson"
      subtitle="Choose an available slot for your active course. Booking alone uses 0 sessions."
      maxWidth={600}
      onClose={onClose}
      ariaLabelledBy="self-book-title"
    >
      {loadError && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}
      {formError && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {loading && !options ? (
        <div className="fg-skeleton" style={{ height: 160 }} />
      ) : options && options.enrolments.length === 0 ? (
        <div className="fg-alert" style={{ background: 'var(--fg-warning-soft)', color: 'var(--fg-warning-text)' }}>
          <AlertTriangle size={18} aria-hidden="true" />
          <span>You do not have an active course enrolment yet. Contact the front desk to enrol.</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-form-grid-2">
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-enrolment">
                Course enrolment
              </label>
              <select
                id="sb-enrolment"
                className="fg-select"
                value={enrolmentId}
                onChange={(e) => setEnrolmentId(e.target.value)}
              >
                {options?.enrolments.map((enr) => (
                  <option key={enr.id} value={enr.id}>
                    {enr.courseName} ({enr.lessonDurationMinutes} min)
                  </option>
                ))}
              </select>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-type">
                Session type
              </label>
              <select
                id="sb-type"
                className="fg-select"
                value={entitlementType}
                onChange={(e) =>
                  setEntitlementType(e.target.value as 'PRACTICAL' | 'THEORY' | 'SIMULATOR')
                }
              >
                {selectedEnrolment?.balances.map((b) => (
                  <option key={b.entitlementType} value={b.entitlementType}>
                    {b.entitlementType.replace(/_/g, ' ')} ({b.remaining} left)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="fg-field">
            <label className="fg-label" htmlFor="sb-date">
              Date (IST)
            </label>
            <input
              id="sb-date"
              type="date"
              min={today}
              className="fg-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {holidayForDate && (
            <div className="fg-alert" style={{ background: 'var(--fg-warning-soft)', color: 'var(--fg-warning-text)' }}>
              <AlertTriangle size={18} aria-hidden="true" />
              <span>
                School holiday: {holidayForDate.label} ({holidayForDate.date}). Choose another day.
              </span>
            </div>
          )}

          {selectedBalance <= 0 && (
            <div className="fg-alert" style={{ background: 'var(--fg-warning-soft)', color: 'var(--fg-warning-text)' }}>
              <AlertTriangle size={18} aria-hidden="true" />
              <span>
                You have 0 {entitlementType.toLowerCase()} sessions left. Contact the front desk for
                extra lessons or a course upgrade.
              </span>
            </div>
          )}

          <div className="fg-form-grid-2">
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-instructor">
                Instructor
              </label>
              <select
                id="sb-instructor"
                className="fg-select"
                value={instructorId}
                onChange={(e) => setInstructorId(e.target.value)}
                required
              >
                {qualifiedInstructors.length === 0 ? (
                  <option value="">No qualified instructors available</option>
                ) : (
                  qualifiedInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.fullName}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-vehicle">
                Vehicle
              </label>
              <select
                id="sb-vehicle"
                className="fg-select"
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                required
              >
                {matchingVehicles.length === 0 ? (
                  <option value="">No available vehicles</option>
                ) : (
                  matchingVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.makeModel}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="fg-field">
            <label className="fg-label" htmlFor="sb-slot">
              Start time slot
            </label>
            <select
              id="sb-slot"
              className="fg-select"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              disabled={Boolean(holidayForDate) || timeSlots.length === 0}
              required
            >
              {timeSlots.length === 0 ? (
                <option value="">No slots on this date</option>
              ) : (
                timeSlots.map((slot) => (
                  <option key={slot.value} value={slot.value} disabled={Boolean(slot.reason)}>
                    {slot.label}
                    {slot.reason ? ` (${slot.reason})` : ' (Available)'}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="fg-form-grid-2">
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-pickup">
                Pickup address (optional)
              </label>
              <input
                id="sb-pickup"
                className="fg-input"
                placeholder="Leave blank to use your saved address"
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
              />
            </div>
            <div className="fg-field">
              <label className="fg-label" htmlFor="sb-pref">
                Instructor preference (optional)
              </label>
              <input
                id="sb-pref"
                className="fg-input"
                placeholder="Preference only — not guaranteed"
                value={preferredInstructorNote}
                onChange={(e) => setPreferredInstructorNote(e.target.value)}
              />
            </div>
          </div>

          <div className="fg-field">
            <label className="fg-label" htmlFor="sb-notes">
              Notes (optional)
            </label>
            <input
              id="sb-notes"
              className="fg-input"
              placeholder="e.g., Focus on parallel parking"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <p className="fg-small fg-muted" style={{ margin: 0 }}>
            Booking uses 0 sessions now. Cancelling 3+ hours before start uses 0 sessions; later
            cancellations use 1 session.
          </p>

          <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="fg-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="fg-btn fg-btn-primary"
              disabled={submitting || selectedBalance <= 0 || Boolean(holidayForDate) || !timeSlot}
            >
              <CalendarCheck2 size={15} aria-hidden="true" />
              <span>{submitting ? 'Booking…' : 'Confirm booking'}</span>
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
