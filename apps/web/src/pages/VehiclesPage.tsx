import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  PERMISSIONS,
  VEHICLE_STATUSES,
  type VehicleCategory,
  type VehicleDTO,
  type VehicleStatus,
} from '@firstgear/shared';
import { AlertCircle, AlertTriangle, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { Modal } from '../components/Modal';
import { SideDrawer } from '../components/SideDrawer';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { ForbiddenPage } from './StatusPages';

interface AffectedBooking {
  id: string;
  startsAt: string;
  learnerName: string;
  status: string;
}

export function VehiclesPage() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRead = hasPermission(PERMISSIONS.VEHICLE_READ);
  const canManage = hasPermission(PERMISSIONS.VEHICLE_MANAGE);
  const canReschedule = hasPermission(PERMISSIONS.LESSON_RESCHEDULE);

  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [affected, setAffected] = useState<AffectedBooking[]>([]);
  const [affectedVehicle, setAffectedVehicle] = useState<VehicleDTO | null>(null);
  const [reassignChoice, setReassignChoice] = useState<Record<string, string>>({});
  const [reassignReason, setReassignReason] = useState<Record<string, string>>({});
  const [reassignBusyId, setReassignBusyId] = useState<string | null>(null);
  const [reassignError, setReassignError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<{
    expiredDocs: Array<{ id: string; registrationNumber: string; documentType: string }>;
    expiringDocs: Array<{ id: string; registrationNumber: string; documentType: string; daysUntilExpiry: number }>;
    openIncidentsCount: number;
    unassignedFinesCount: number;
  } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [regNo, setRegNo] = useState('');
  const [category, setCategory] = useState<VehicleCategory>('CAR');
  const [makeModel, setMakeModel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [statusTarget, setStatusTarget] = useState<VehicleDTO | null>(null);
  const [nextStatus, setNextStatus] = useState<VehicleStatus>('MAINTENANCE');
  const [statusReason, setStatusReason] = useState('');

  const loadVehicles = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: VehicleDTO[] }>('/vehicles');
      setVehicles(res.data);
      const alertRes = await apiRequest<{ data: typeof alerts }>('/fleet/alerts').catch(() => null);
      if (alertRes) setAlerts(alertRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load vehicles.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadVehicles();
  }, [loadVehicles]);

  if (!canRead) return <ForbiddenPage />;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest('/vehicles', {
        method: 'POST',
        body: {
          registrationNumber: regNo.trim().toUpperCase(),
          vehicleCategory: category,
          makeModel: makeModel.trim(),
        },
      });
      setShowCreate(false);
      setRegNo('');
      setMakeModel('');
      setFeedback('Vehicle added to fleet.');
      await loadVehicles();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to add vehicle.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    setError(null);
    setAffected([]);
    try {
      const res = await apiRequest<{
        data: { vehicle: VehicleDTO; affectedBookings: AffectedBooking[] };
      }>(`/vehicles/${statusTarget.id}/status`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          ...(statusReason.trim() ? { reason: statusReason.trim() } : {}),
        },
      });
      setStatusTarget(null);
      setStatusReason('');
      setAffected(res.data.affectedBookings);
      setAffectedVehicle(res.data.affectedBookings.length > 0 ? res.data.vehicle : null);
      setReassignError(null);
      setFeedback(
        `Vehicle ${res.data.vehicle.registrationNumber} marked ${res.data.vehicle.status}.`,
      );
      pushToast(
        res.data.affectedBookings.length > 0 ? 'info' : 'success',
        res.data.affectedBookings.length > 0
          ? `${res.data.affectedBookings.length} booking(s) need reassignment.`
          : `${res.data.vehicle.registrationNumber} marked ${res.data.vehicle.status}.`,
      );
      await loadVehicles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update vehicle status.');
    }
  };

  const handleReassignBooking = async (booking: AffectedBooking) => {
    const nextVehicleId = reassignChoice[booking.id];
    const reason = (reassignReason[booking.id] ?? '').trim();
    if (!nextVehicleId) {
      setReassignError('Select an available replacement vehicle first.');
      return;
    }
    if (reason.length < 3) {
      setReassignError('Provide a short reason (at least 3 characters) for reassignment.');
      return;
    }
    setReassignBusyId(booking.id);
    setReassignError(null);
    try {
      await apiRequest(`/lessons/${booking.id}/reschedule`, {
        method: 'POST',
        body: {
          startsAt: booking.startsAt,
          vehicleId: nextVehicleId,
          reason,
        },
      });
      setAffected((prev) => prev.filter((b) => b.id !== booking.id));
      pushToast('success', `Reassigned ${booking.learnerName}'s lesson to replacement vehicle.`);
    } catch (err) {
      setReassignError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reassign vehicle. Check for slot conflicts.',
      );
    } finally {
      setReassignBusyId(null);
    }
  };

  const badgeTone = (status: VehicleStatus) => {
    if (status === 'AVAILABLE') return 'success' as const;
    if (status === 'BREAKDOWN') return 'danger' as const;
    if (status === 'MAINTENANCE' || status === 'INACTIVE') return 'warning' as const;
    return 'info' as const;
  };

  return (
    <div>
      <PageHeader
        kicker="Fleet"
        title="Vehicles"
        subtitle="Vehicles marked Breakdown, Maintenance, or Inactive are automatically blocked from new bookings."
        actions={
          canManage ? (
            <button
              type="button"
              className="fg-btn fg-btn-primary"
              onClick={() => {
                setFormError(null);
                setShowCreate(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add vehicle</span>
            </button>
          ) : undefined
        }
      />

      {feedback && (
        <div className="fg-alert fg-alert-success" role="status">
          <span>{feedback}</span>
        </div>
      )}
      {alerts &&
        (alerts.expiredDocs.length > 0 ||
          alerts.expiringDocs.length > 0 ||
          alerts.openIncidentsCount > 0 ||
          alerts.unassignedFinesCount > 0) && (
          <div className="fg-alert fg-alert-warning" role="status">
            <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            <div className="fg-small">
              <strong>Fleet attention needed:</strong>{' '}
              {alerts.expiredDocs.length > 0 && `${alerts.expiredDocs.length} expired doc(s). `}
              {alerts.expiringDocs.length > 0 && `${alerts.expiringDocs.length} expiring soon. `}
              {alerts.openIncidentsCount > 0 && `${alerts.openIncidentsCount} open incident(s). `}
              {alerts.unassignedFinesCount > 0 &&
                `${alerts.unassignedFinesCount} traffic fine(s) under review.`}
            </div>
          </div>
        )}
      {affected.length > 0 && affectedVehicle && (
        <div className="fg-alert fg-alert-warning" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            <strong>{affected.length} future booking(s) affected on {affectedVehicle.registrationNumber}.</strong>
          </div>
          <Link to="/schedule" className="fg-btn">Open schedule</Link>
        </div>
      )}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="fg-card">
          <div className="fg-skeleton" />
        </div>
      ) : vehicles.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No vehicles added yet</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Add your training cars and scooters to enable lesson scheduling.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Registration</th>
                <th>Vehicle</th>
                <th>Category</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v.id}>
                  <td style={{ fontWeight: 600 }}>{v.registrationNumber}</td>
                  <td>{v.makeModel}</td>
                  <td>{v.vehicleCategory === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'}</td>
                  <td>
                    <StatusBadge tone={badgeTone(v.status)} label={v.status} />
                  </td>
                  <td>
                    <div className="fg-row-actions">
                      <Link to={`/vehicles/${v.id}`} className="fg-btn">
                        Fleet details
                      </Link>
                      {canManage && (
                        <button
                          type="button"
                          className="fg-btn"
                          onClick={() => {
                            setStatusTarget(v);
                            setNextStatus(v.status === 'AVAILABLE' ? 'BREAKDOWN' : 'AVAILABLE');
                            setStatusReason('');
                          }}
                        >
                          Change status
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

      {showCreate && (
        <Modal title="Add vehicle" onClose={() => setShowCreate(false)} ariaLabelledBy="add-veh-title">
            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={(e) => void handleCreate(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="veh-reg">
                  Registration number
                </label>
                <input
                  id="veh-reg"
                  className="fg-input"
                  placeholder="MH-12-AB-1234"
                  required
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                />
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="veh-cat">
                  Category
                </label>
                <select
                  id="veh-cat"
                  className="fg-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VehicleCategory)}
                >
                  <option value="CAR">Car (dual-control)</option>
                  <option value="TWO_WHEELER">Two-Wheeler (scooter)</option>
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="veh-model">
                  Make &amp; model
                </label>
                <input
                  id="veh-model"
                  className="fg-input"
                  placeholder="Maruti Swift Dual-Control"
                  required
                  value={makeModel}
                  onChange={(e) => setMakeModel(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving…' : 'Save vehicle'}
                </button>
              </div>
            </form>
        </Modal>
      )}

      {statusTarget && (
        <Modal
          title={`Update status — ${statusTarget.registrationNumber}`}
          onClose={() => setStatusTarget(null)}
          ariaLabelledBy="veh-status-title"
        >
            <form onSubmit={(e) => void handleStatusSave(e)}>
              <div className="fg-field">
                <label className="fg-label" htmlFor="veh-next-status">
                  New status
                </label>
                <select
                  id="veh-next-status"
                  className="fg-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as VehicleStatus)}
                >
                  {VEHICLE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fg-field">
                <label className="fg-label" htmlFor="veh-status-reason">
                  Reason (optional)
                </label>
                <input
                  id="veh-status-reason"
                  className="fg-input"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="fg-btn" onClick={() => setStatusTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary">
                  Save status
                </button>
              </div>
            </form>
        </Modal>
      )}

      {affected.length > 0 && affectedVehicle && (
        <SideDrawer
          title="Reassign affected lessons"
          subtitle={`${affectedVehicle.registrationNumber} is unavailable. Assign a matching AVAILABLE vehicle or open Schedule.`}
          onClose={() => setAffected([])}
        >
          {reassignError && (
            <div className="fg-alert fg-alert-error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{reassignError}</span>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {affected.map((b) => {
              const replacements = vehicles.filter(
                (v) =>
                  v.id !== affectedVehicle.id &&
                  v.status === 'AVAILABLE' &&
                  v.vehicleCategory === affectedVehicle.vehicleCategory,
              );
              return (
                <div
                  key={b.id}
                  style={{
                    paddingBottom: 14,
                    borderBottom: '1px solid var(--fg-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{b.learnerName}</strong>
                    <div className="fg-small fg-muted fg-tnum">{formatIstDateTime(b.startsAt)}</div>
                  </div>
                  {canReschedule ? (
                    <>
                      <select
                        className="fg-select"
                        aria-label={`Replacement vehicle for ${b.learnerName}`}
                        value={reassignChoice[b.id] ?? ''}
                        onChange={(e) =>
                          setReassignChoice((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                      >
                        <option value="">
                          {replacements.length > 0
                            ? 'Select replacement vehicle…'
                            : 'No matching AVAILABLE vehicles'}
                        </option>
                        {replacements.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.registrationNumber} — {r.makeModel}
                          </option>
                        ))}
                      </select>
                      <input
                        className="fg-input"
                        aria-label={`Reassignment reason for ${b.learnerName}`}
                        placeholder="Reason (e.g., Breakdown replacement)"
                        value={reassignReason[b.id] ?? ''}
                        onChange={(e) =>
                          setReassignReason((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="fg-btn fg-btn-primary"
                        disabled={reassignBusyId === b.id || replacements.length === 0}
                        onClick={() => void handleReassignBooking(b)}
                      >
                        {reassignBusyId === b.id ? 'Reassigning…' : 'Reassign vehicle'}
                      </button>
                    </>
                  ) : (
                    <Link to="/schedule" className="fg-btn">Open in Schedule</Link>
                  )}
                </div>
              );
            })}
          </div>
        </SideDrawer>
      )}
    </div>
  );
}
