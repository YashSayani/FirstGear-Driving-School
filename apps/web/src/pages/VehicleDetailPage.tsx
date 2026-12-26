import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_TYPES,
  MAINTENANCE_TYPES,
  PERMISSIONS,
  VEHICLE_DOCUMENT_TYPES,
  type FuelRecordDTO,
  type IncidentSeverity,
  type IncidentType,
  type MaintenanceRecordDTO,
  type MaintenanceType,
  type TrafficFineDTO,
  type VehicleDocumentDTO,
  type VehicleDocumentType,
  type VehicleDTO,
  type VehicleIncidentDTO,
  type VehicleOperatingCostSummaryDTO,
} from '@firstgear/shared';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';
import { ApiClientError, apiRequest, formatInrPaise, formatIstDateTime, todayIstIso } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';

interface FleetPayload {
  vehicle: VehicleDTO;
  summary: VehicleOperatingCostSummaryDTO;
  documents: VehicleDocumentDTO[];
  maintenance: MaintenanceRecordDTO[];
  fuel: FuelRecordDTO[];
  incidents: VehicleIncidentDTO[];
  fines: TrafficFineDTO[];
}

export function VehicleDetailPage() {
  const { vehicleId } = useParams<{ vehicleId: string }>();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.VEHICLE_MANAGE);

  const [fleet, setFleet] = useState<FleetPayload | null>(null);
  const [activeTab, setActiveTab] = useState<'docs' | 'maintenance' | 'fuel' | 'incidents' | 'fines'>('docs');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const today = todayIstIso();
  // Document form
  const [docType, setDocType] = useState<VehicleDocumentType>('INSURANCE');
  const [docRef, setDocRef] = useState('');
  const [docExpiry, setDocExpiry] = useState(today);
  // Maintenance form
  const [maintType, setMaintType] = useState<MaintenanceType>('SERVICE');
  const [maintDesc, setMaintDesc] = useState('');
  const [maintCost, setMaintCost] = useState('0');
  const [maintDowntime, setMaintDowntime] = useState('');
  const [markReturned, setMarkReturned] = useState(false);
  // Fuel form
  const [fuelLiters, setFuelLiters] = useState('20');
  const [fuelCost, setFuelCost] = useState('2000');
  const [fuelOdo, setFuelOdo] = useState('');
  // Incident form
  const [incType, setIncType] = useState<IncidentType>('BREAKDOWN_REPORT');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incDesc, setIncDesc] = useState('');
  // Fine form (BR-10 defaults UNASSIGNED_UNDER_REVIEW)
  const [fineChallan, setFineChallan] = useState('');
  const [fineAmount, setFineAmount] = useState('500');
  const [fineNotes, setFineNotes] = useState('');

  const loadFleet = useCallback(async () => {
    if (!vehicleId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: FleetPayload }>(`/vehicles/${vehicleId}/fleet`);
      setFleet(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load vehicle details.');
    } finally {
      setLoading(false);
    }
  }, [vehicleId]);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  if (loading) {
    return (
      <div className="fg-card">
        <div className="fg-skeleton" style={{ width: '40%', marginBottom: 12 }} />
        <div className="fg-skeleton" />
      </div>
    );
  }

  if (!fleet) {
    return (
      <div className="fg-card">
        <h1 className="fg-h2">Vehicle not found</h1>
        <p className="fg-muted">{error ?? 'The requested vehicle is unavailable.'}</p>
        <Link to="/vehicles" className="fg-btn">
          Back to vehicles
        </Link>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, okMessage: string) => {
    setError(null);
    setFeedback(null);
    try {
      await fn();
      setFeedback(okMessage);
      await loadFleet();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed.');
    }
  };

  const handleAddDoc = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await apiRequest(`/vehicles/${fleet.vehicle.id}/documents`, {
        method: 'POST',
        body: {
          documentType: docType,
          ...(docRef.trim() ? { referenceNumber: docRef.trim() } : {}),
          expiryDate: docExpiry,
        },
      });
      setDocRef('');
    }, 'Vehicle document added.');
  };

  const handleAddMaint = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await apiRequest(`/vehicles/${fleet.vehicle.id}/maintenance`, {
        method: 'POST',
        body: {
          maintenanceType: maintType,
          serviceDate: today,
          description: maintDesc.trim(),
          costPaise: Math.round(Number(maintCost) * 100),
          ...(maintDowntime.trim() ? { downtimeHours: Number(maintDowntime) } : {}),
          markReturnedToService: markReturned,
        },
      });
      setMaintDesc('');
      setMaintDowntime('');
      setMarkReturned(false);
    }, markReturned ? 'Maintenance saved and vehicle returned to Available.' : 'Maintenance record saved.');
  };

  const handleAddFuel = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await apiRequest(`/vehicles/${fleet.vehicle.id}/fuel`, {
        method: 'POST',
        body: {
          fueledDate: today,
          litersMl: Math.round(Number(fuelLiters) * 1000),
          costPaise: Math.round(Number(fuelCost) * 100),
          ...(fuelOdo.trim() ? { odometerKm: Number(fuelOdo) } : {}),
        },
      });
      setFuelOdo('');
    }, 'Fuel log added.');
  };

  const handleAddIncident = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await apiRequest(`/vehicles/${fleet.vehicle.id}/incidents`, {
        method: 'POST',
        body: {
          incidentType: incType,
          severity: incSeverity,
          description: incDesc.trim(),
        },
      });
      setIncDesc('');
    }, 'Incident report recorded.');
  };

  const handleAddFine = (e: FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      await apiRequest(`/vehicles/${fleet.vehicle.id}/fines`, {
        method: 'POST',
        body: {
          ...(fineChallan.trim() ? { challanNumber: fineChallan.trim() } : {}),
          fineDate: today,
          amountPaise: Math.round(Number(fineAmount) * 100),
          attributionStatus: 'UNASSIGNED_UNDER_REVIEW',
          ...(fineNotes.trim() ? { notes: fineNotes.trim() } : {}),
        },
      });
      setFineChallan('');
      setFineNotes('');
    }, 'Traffic fine logged under Unassigned / Under Review (BR-10).');
  };

  const { vehicle, summary } = fleet;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <Link to="/vehicles" className="fg-small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to vehicles
        </Link>
        <div className="fg-page-header" style={{ marginTop: 8, marginBottom: 0 }}>
          <div>
            <p className="fg-kicker">Fleet operations</p>
            <h1 className="fg-h1">{vehicle.registrationNumber}</h1>
            <p className="fg-subtitle">
              {vehicle.makeModel} · {vehicle.vehicleCategory === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'}
            </p>
          </div>
          <StatusBadge
            tone={vehicle.status === 'AVAILABLE' ? 'success' : vehicle.status === 'BREAKDOWN' ? 'danger' : 'warning'}
            label={vehicle.status}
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

      {/* Operating Cost Summary (FR-VEH-10) */}
      <section className="fg-summary-strip" aria-label="Vehicle operating cost summary" style={{ marginBottom: 0 }}>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Total operating cost</div>
          <div className="fg-summary-value" style={{ color: 'var(--fg-primary)' }}>
            {formatInrPaise(summary.totalOperatingCostPaise)}
          </div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Maintenance</div>
          <div className="fg-summary-value">{formatInrPaise(summary.maintenanceCostPaise)}</div>
          <div className="fg-summary-meta">{summary.totalDowntimeHours}h downtime</div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Fuel spend</div>
          <div className="fg-summary-value">{formatInrPaise(summary.fuelCostPaise)}</div>
          <div className="fg-summary-meta">{(summary.totalFuelMl / 1000).toFixed(1)} L logged</div>
        </div>
        <div className="fg-summary-cell">
          <div className="fg-summary-label">Traffic fines</div>
          <div className="fg-summary-value">{formatInrPaise(summary.finesCostPaise)}</div>
          <div className="fg-summary-meta">{summary.unassignedFinesCount} under review</div>
        </div>
      </section>

      <nav className="fg-tabs" role="tablist" aria-label="Vehicle sections">
        {(
          [
            { id: 'docs', label: `Docs (${fleet.documents.length})` },
            { id: 'maintenance', label: `Maintenance (${fleet.maintenance.length})` },
            { id: 'fuel', label: `Fuel (${fleet.fuel.length})` },
            { id: 'incidents', label: `Incidents (${fleet.incidents.length})` },
            { id: 'fines', label: `Fines (${fleet.fines.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`fg-tab${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Vehicle Documents & Expiry Tracking (FR-VEH-06) */}
      {activeTab === 'docs' && <section className="fg-card">
        <h2 className="fg-h2">Documents &amp; Expiry</h2>
        {canManage && (
          <form onSubmit={handleAddDoc} className="fg-toolbar" style={{ marginTop: 12 }}>
            <select
              className="fg-select"
              style={{ maxWidth: 160 }}
              value={docType}
              onChange={(e) => setDocType(e.target.value as VehicleDocumentType)}
            >
              {VEHICLE_DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              className="fg-input"
              style={{ maxWidth: 180 }}
              placeholder="Policy / Ref no."
              value={docRef}
              onChange={(e) => setDocRef(e.target.value)}
            />
            <input
              type="date"
              className="fg-input"
              style={{ maxWidth: 170 }}
              required
              value={docExpiry}
              onChange={(e) => setDocExpiry(e.target.value)}
            />
            <button type="submit" className="fg-btn fg-btn-primary">
              <Plus size={15} aria-hidden="true" /> Add document
            </button>
          </form>
        )}
        {fleet.documents.length === 0 ? (
          <p className="fg-muted" style={{ margin: '8px 0 0' }}>No insurance, PUC, or registration documents logged yet.</p>
        ) : (
          <div className="fg-table-wrap" style={{ marginTop: 12 }}>
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Reference</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {fleet.documents.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.documentType}</td>
                    <td>{d.referenceNumber ?? '—'}</td>
                    <td>{d.expiryDate}</td>
                    <td>
                      <StatusBadge
                        tone={d.expiryState === 'EXPIRED' ? 'danger' : d.expiryState === 'EXPIRING_SOON' ? 'warning' : 'success'}
                        label={
                          d.expiryState === 'EXPIRED'
                            ? `Expired (${Math.abs(d.daysUntilExpiry)}d ago)`
                            : d.expiryState === 'EXPIRING_SOON'
                              ? `Expiring in ${d.daysUntilExpiry}d`
                              : 'Valid'
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {/* Maintenance & Servicing (FR-VEH-07) */}
      {activeTab === 'maintenance' && <section className="fg-card">
        <h2 className="fg-h2">Maintenance &amp; Servicing</h2>
        {canManage && (
          <form onSubmit={handleAddMaint} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12, alignItems: 'center' }}>
            <select
              className="fg-select"
              style={{ maxWidth: 150 }}
              value={maintType}
              onChange={(e) => setMaintType(e.target.value as MaintenanceType)}
            >
              {MAINTENANCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              className="fg-input"
              style={{ flex: '1 1 200px' }}
              placeholder="Work done / description"
              required
              value={maintDesc}
              onChange={(e) => setMaintDesc(e.target.value)}
            />
            <input
              type="number"
              min="0"
              className="fg-input"
              style={{ maxWidth: 120 }}
              placeholder="Cost (₹)"
              required
              value={maintCost}
              onChange={(e) => setMaintCost(e.target.value)}
            />
            <input
              type="number"
              min="0"
              className="fg-input"
              style={{ maxWidth: 130 }}
              placeholder="Downtime (h)"
              value={maintDowntime}
              onChange={(e) => setMaintDowntime(e.target.value)}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
              <input
                type="checkbox"
                checked={markReturned}
                onChange={(e) => setMarkReturned(e.target.checked)}
              />
              Return to Available
            </label>
            <button type="submit" className="fg-btn fg-btn-primary">
              Log service
            </button>
          </form>
        )}
        {fleet.maintenance.length === 0 ? (
          <p className="fg-muted" style={{ margin: '8px 0 0' }}>No maintenance entries recorded yet.</p>
        ) : (
          <div className="fg-table-wrap" style={{ marginTop: 12 }}>
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {fleet.maintenance.map((m) => (
                  <tr key={m.id}>
                    <td>{m.serviceDate}</td>
                    <td><StatusBadge tone="info" label={m.maintenanceType} /></td>
                    <td>{m.description}</td>
                    <td style={{ fontWeight: 600 }}>{formatInrPaise(m.costPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {/* Fuel Logs (FR-VEH-07) */}
      {activeTab === 'fuel' && <section className="fg-card">
        <h2 className="fg-h2">Fuel Logs</h2>
        {canManage && (
          <form onSubmit={handleAddFuel} className="fg-toolbar" style={{ marginTop: 12 }}>
            <input
              type="number"
              step="0.1"
              min="0.1"
              className="fg-input"
              style={{ maxWidth: 130 }}
              placeholder="Liters"
              required
              value={fuelLiters}
              onChange={(e) => setFuelLiters(e.target.value)}
            />
            <input
              type="number"
              min="0"
              className="fg-input"
              style={{ maxWidth: 130 }}
              placeholder="Cost (₹)"
              required
              value={fuelCost}
              onChange={(e) => setFuelCost(e.target.value)}
            />
            <input
              type="number"
              min="0"
              className="fg-input"
              style={{ maxWidth: 150 }}
              placeholder="Odometer (km)"
              value={fuelOdo}
              onChange={(e) => setFuelOdo(e.target.value)}
            />
            <button type="submit" className="fg-btn fg-btn-primary">
              Log fuel
            </button>
          </form>
        )}
        {fleet.fuel.length === 0 ? (
          <p className="fg-muted" style={{ margin: '8px 0 0' }}>No fuel entries logged yet.</p>
        ) : (
          <div className="fg-table-wrap" style={{ marginTop: 12 }}>
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Volume</th>
                  <th>Odometer</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {fleet.fuel.map((f) => (
                  <tr key={f.id}>
                    <td>{f.fueledDate}</td>
                    <td>{(f.litersMl / 1000).toFixed(2)} L</td>
                    <td>{f.odometerKm !== null ? `${f.odometerKm} km` : '—'}</td>
                    <td style={{ fontWeight: 600 }}>{formatInrPaise(f.costPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {/* Incidents & Damage (FR-VEH-08) */}
      {activeTab === 'incidents' && <section className="fg-card">
        <h2 className="fg-h2">Incidents &amp; Breakdown Reports</h2>
        <form onSubmit={handleAddIncident} className="fg-toolbar" style={{ marginTop: 12 }}>
          <select
            className="fg-select"
            style={{ maxWidth: 180 }}
            value={incType}
            onChange={(e) => setIncType(e.target.value as IncidentType)}
          >
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            className="fg-select"
            style={{ maxWidth: 130 }}
            value={incSeverity}
            onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
          >
            {INCIDENT_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            className="fg-input"
            style={{ flex: '1 1 200px' }}
            placeholder="Describe issue or damage…"
            required
            value={incDesc}
            onChange={(e) => setIncDesc(e.target.value)}
          />
          <button type="submit" className="fg-btn fg-btn-danger">
            Report issue
          </button>
        </form>
        {fleet.incidents.length > 0 && (
          <div className="fg-table-wrap" style={{ marginTop: 12 }}>
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Time (IST)</th>
                  <th>Type</th>
                  <th>Severity</th>
                  <th>Description</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {fleet.incidents.map((i) => (
                  <tr key={i.id}>
                    <td className="fg-small">{formatIstDateTime(i.occurredAt)}</td>
                    <td>{i.incidentType.replace(/_/g, ' ')}</td>
                    <td>
                      <StatusBadge
                        tone={i.severity === 'HIGH' ? 'danger' : i.severity === 'MEDIUM' ? 'warning' : 'neutral'}
                        label={i.severity}
                      />
                    </td>
                    <td>{i.description}</td>
                    <td><StatusBadge tone="info" label={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {/* Traffic Fines (FR-VEH-09, BR-10) */}
      {activeTab === 'fines' && <section className="fg-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 className="fg-h2">Traffic Fines</h2>
            <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
              BR-10: Fines default to <strong>Unassigned / Under Review</strong>. Driver attribution
              requires supporting evidence.
            </p>
          </div>
        </div>
        {canManage && (
          <form onSubmit={handleAddFine} className="fg-toolbar" style={{ marginTop: 12 }}>
            <input
              className="fg-input"
              style={{ maxWidth: 160 }}
              placeholder="Challan no."
              value={fineChallan}
              onChange={(e) => setFineChallan(e.target.value)}
            />
            <input
              type="number"
              min="1"
              className="fg-input"
              style={{ maxWidth: 130 }}
              placeholder="Amount (₹)"
              required
              value={fineAmount}
              onChange={(e) => setFineAmount(e.target.value)}
            />
            <input
              className="fg-input"
              style={{ flex: '1 1 200px' }}
              placeholder="Notes (optional)"
              value={fineNotes}
              onChange={(e) => setFineNotes(e.target.value)}
            />
            <button type="submit" className="fg-btn fg-btn-primary">
              Log fine
            </button>
          </form>
        )}
        {fleet.fines.length > 0 && (
          <div className="fg-table-wrap" style={{ marginTop: 12 }}>
            <table className="fg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Challan</th>
                  <th>Amount</th>
                  <th>Attribution</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {fleet.fines.map((f) => (
                  <tr key={f.id}>
                    <td>{f.fineDate}</td>
                    <td>{f.challanNumber ?? '—'}</td>
                    <td style={{ fontWeight: 600 }}>{formatInrPaise(f.amountPaise)}</td>
                    <td>
                      <StatusBadge
                        tone={f.attributionStatus === 'ATTRIBUTED' ? 'info' : 'warning'}
                        label={f.attributionStatus.replace(/_/g, ' ')}
                      />
                    </td>
                    <td><StatusBadge tone={f.paymentStatus === 'PAID' ? 'success' : 'neutral'} label={f.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </div>
  );
}
