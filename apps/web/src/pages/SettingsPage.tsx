import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  PERMISSIONS,
  type FlaggedLessonConflictDTO,
  type HolidayEntry,
  type PolicyPlaceholderDTO,
  type SchedulingSettingsDTO,
} from '@firstgear/shared';
import { AlertCircle, AlertTriangle, CalendarOff, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.SETTINGS_READ);
  const canManage = hasPermission(PERMISSIONS.SETTINGS_MANAGE);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [openTime, setOpenTime] = useState('06:00');
  const [closeTime, setCloseTime] = useState('20:00');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [bufferMinutes, setBufferMinutes] = useState('0');
  const [holidays, setHolidays] = useState<HolidayEntry[]>([]);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayLabel, setNewHolidayLabel] = useState('');

  const [pendingPolicies, setPendingPolicies] = useState<PolicyPlaceholderDTO[]>([]);
  const [flaggedConflicts, setFlaggedConflicts] = useState<FlaggedLessonConflictDTO[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: SchedulingSettingsDTO }>('/settings');
      const d = res.data;
      setOpenTime(d.operatingHours.start);
      setCloseTime(d.operatingHours.end);
      setTimezone(d.operatingHours.timezone);
      setBufferMinutes(String(d.pickupTravelBufferMinutes));
      setHolidays(d.holidays);
      setPendingPolicies(d.pendingPolicies);
      setFlaggedConflicts(d.flaggedConflicts);
      setUpdatedAt(d.updatedAt);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load settings.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleAddHoliday = () => {
    const trimmedLabel = newHolidayLabel.trim();
    if (!newHolidayDate || !trimmedLabel) {
      setError('Enter both a holiday date and label before adding.');
      return;
    }
    setError(null);
    setHolidays((prev) => {
      const next = prev.filter((h) => h.date !== newHolidayDate);
      next.push({ date: newHolidayDate, label: trimmedLabel });
      return next.sort((a, b) => a.date.localeCompare(b.date));
    });
    setNewHolidayDate('');
    setNewHolidayLabel('');
  };

  const handleRemoveHoliday = (date: string) => {
    setHolidays((prev) => prev.filter((h) => h.date !== date));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    setFeedback(null);

    const parsedBuffer = Number(bufferMinutes);
    if (!Number.isInteger(parsedBuffer) || parsedBuffer < 0 || parsedBuffer > 180) {
      setError('Pickup travel buffer must be a whole number between 0 and 180 minutes.');
      return;
    }
    if (openTime >= closeTime) {
      setError('Closing time must be later than opening time.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ data: SchedulingSettingsDTO }>('/settings', {
        method: 'PATCH',
        body: {
          operatingHours: { start: openTime, end: closeTime, timezone },
          pickupTravelBufferMinutes: parsedBuffer,
          holidays,
        },
      });
      setHolidays(res.data.holidays);
      setPendingPolicies(res.data.pendingPolicies);
      setFlaggedConflicts(res.data.flaggedConflicts);
      setUpdatedAt(res.data.updatedAt);

      const conflictCount = res.data.flaggedConflicts.length;
      const msg =
        conflictCount > 0
          ? `Settings saved and audited. ${conflictCount} existing lesson(s) now conflict and need review.`
          : 'Settings saved and audited.';
      setFeedback(msg);
      pushToast(conflictCount > 0 ? 'info' : 'success', msg);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (!canRead) {
    return (
      <div className="fg-card" role="alert" style={{ padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldAlert size={22} className="fg-muted" aria-hidden="true" />
          <h1 className="fg-h2" style={{ margin: 0 }}>Permission denied</h1>
        </div>
        <p className="fg-muted" style={{ marginTop: 8 }}>
          Only authorized administrators can view or modify school scheduling settings.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="Configuration"
        title="School Settings"
        subtitle={
          updatedAt
            ? `Audited scheduling hours, pickup travel buffer, and holidays. Last updated ${formatIstDateTime(updatedAt)}.`
            : 'Audited scheduling hours, pickup travel buffer, and holidays. Undecided policy rules stay marked Policy pending.'
        }
      />

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          {feedback}
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {flaggedConflicts.length > 0 && (
        <div className="fg-card" role="region" aria-label="Flagged schedule conflicts" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
            <AlertTriangle size={18} aria-hidden="true" />
            <h2 className="fg-h3" style={{ margin: 0 }}>
              Existing Bookings Conflicting With Current Settings ({flaggedConflicts.length})
            </h2>
          </div>
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Learner</th>
                  <th>Scheduled Slot (IST)</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {flaggedConflicts.map((c) => (
                  <tr key={c.lessonId}>
                    <td><strong>{c.learnerName}</strong></td>
                    <td>{formatIstDateTime(c.startsAt)}</td>
                    <td className="fg-small">{c.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loading ? (
        <div className="fg-card" role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="fg-card">
            <h2 className="fg-h3" style={{ marginBottom: 14 }}>Operating Hours & Travel Buffer</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
              <label className="fg-field">
                <span className="fg-label">Opening Time ({timezone})</span>
                <input
                  type="time"
                  className="fg-input"
                  value={openTime}
                  disabled={!canManage || saving}
                  onChange={(e) => setOpenTime(e.target.value)}
                  required
                />
              </label>
              <label className="fg-field">
                <span className="fg-label">Closing Time ({timezone})</span>
                <input
                  type="time"
                  className="fg-input"
                  value={closeTime}
                  disabled={!canManage || saving}
                  onChange={(e) => setCloseTime(e.target.value)}
                  required
                />
              </label>
              <label className="fg-field">
                <span className="fg-label">Pickup Travel Buffer (minutes)</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  step={1}
                  className="fg-input"
                  value={bufferMinutes}
                  disabled={!canManage || saving}
                  onChange={(e) => setBufferMinutes(e.target.value)}
                  required
                />
                <span className="fg-small fg-muted">
                  0 minutes allows back-to-back bookings (Policy pending until confirmed).
                </span>
              </label>
            </div>
          </div>

          <div className="fg-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <h2 className="fg-h3" style={{ margin: 0 }}>School Holidays</h2>
              <StatusBadge tone="neutral" label={`${holidays.length} configured`} />
            </div>

            {canManage && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 16 }}>
                <label className="fg-field" style={{ flex: '0 0 180px' }}>
                  <span className="fg-label">Date</span>
                  <input
                    type="date"
                    className="fg-input"
                    value={newHolidayDate}
                    disabled={saving}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                  />
                </label>
                <label className="fg-field" style={{ flex: '1 1 220px' }}>
                  <span className="fg-label">Holiday Label</span>
                  <input
                    type="text"
                    className="fg-input"
                    placeholder="e.g. Republic Day"
                    maxLength={80}
                    value={newHolidayLabel}
                    disabled={saving}
                    onChange={(e) => setNewHolidayLabel(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="fg-btn"
                  disabled={saving}
                  onClick={handleAddHoliday}
                  style={{ minHeight: 44 }}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Add holiday</span>
                </button>
              </div>
            )}

            {holidays.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 20 }}>
                <CalendarOff size={22} className="fg-muted" aria-hidden="true" />
                <p className="fg-small fg-muted" style={{ marginTop: 6 }}>No holidays configured.</p>
              </div>
            ) : (
              <div className="fg-table-wrap">
                <table className="fg-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Holiday</th>
                      {canManage && <th style={{ width: 96 }}>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {holidays.map((h) => (
                      <tr key={h.date}>
                        <td className="fg-tabular"><strong>{h.date}</strong></td>
                        <td>{h.label}</td>
                        {canManage && (
                          <td>
                            <button
                              type="button"
                              className="fg-btn"
                              aria-label={`Remove holiday ${h.label}`}
                              disabled={saving}
                              onClick={() => handleRemoveHoliday(h.date)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canManage && (
              <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={saving} style={{ minHeight: 44 }}>
                  <Save size={16} aria-hidden="true" />
                  <span>{saving ? 'Saving…' : 'Save settings'}</span>
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      <div className="fg-card" style={{ marginTop: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <h2 className="fg-h3" style={{ margin: 0 }}>Undecided Business Policies (Read-Only)</h2>
          <StatusBadge tone="warning" label="Policy pending" />
        </div>
        {pendingPolicies.length === 0 ? (
          <p className="fg-small fg-muted">No pending policy placeholders recorded.</p>
        ) : (
          <div className="fg-table-wrap">
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Policy Key</th>
                  <th>Status</th>
                  <th>Current Placeholder</th>
                </tr>
              </thead>
              <tbody>
                {pendingPolicies.map((p) => (
                  <tr key={p.key}>
                    <td><code>{p.key}</code></td>
                    <td>
                      <StatusBadge
                        tone={p.status === 'CONFIRMED' ? 'success' : 'warning'}
                        label={p.status === 'CONFIRMED' ? 'Confirmed' : 'Policy pending'}
                      />
                    </td>
                    <td className="fg-small fg-muted"><code>{JSON.stringify(p.value)}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
