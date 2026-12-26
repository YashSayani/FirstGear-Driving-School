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
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

interface AffectedBooking {
  id: string;
  startsAt: string;
  learnerName: string;
  status: string;
}

export function VehiclesPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.VEHICLE_READ);
  const canManage = hasPermission(PERMISSIONS.VEHICLE_MANAGE);

  const [vehicles, setVehicles] = useState<VehicleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [affected, setAffected] = useState<AffectedBooking[]>([]);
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
      setFeedback(
        `Vehicle ${res.data.vehicle.registrationNumber} marked ${res.data.vehicle.status}.`,
      );
      await loadVehicles();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update vehicle status.');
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
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Vehicles</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            Vehicles marked Breakdown, Maintenance, or Inactive are automatically blocked from new
            bookings.
          </p>
        </div>
        {canManage && (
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
        )}
      </div>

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
      {affected.length > 0 && (
        <div className="fg-alert" style={{ background: 'var(--fg-warning-soft)', color: 'var(--fg-warning)' }} role="alert">
          <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div>
            <strong>{affected.length} future booking(s) affected!</strong>
            <div className="fg-small">
              Reassign or reschedule: {affected.map((b) => `${b.learnerName} (${formatIstDateTime(b.startsAt)})`).join(', ')}
            </div>
          </div>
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
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-veh-title">
          <div className="fg-card fg-modal">
            <h2 id="add-veh-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Add vehicle
            </h2>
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
          </div>
        </div>
      )}

      {statusTarget && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="veh-status-title">
          <div className="fg-card fg-modal">
            <h2 id="veh-status-title" className="fg-h2">
              Update status — {statusTarget.registrationNumber}
            </h2>
            <form onSubmit={(e) => void handleStatusSave(e)} style={{ marginTop: 12 }}>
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
          </div>
        </div>
      )}
    </div>
  );
}
