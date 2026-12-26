import { useCallback, useEffect, useState } from 'react';
import { PERMISSIONS, type AuditLogDTO, type PaginatedResponse } from '@firstgear/shared';
import { AlertCircle } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function AuditLogPage() {
  const { hasPermission } = useAuth();
  const canRead = hasPermission(PERMISSIONS.AUDIT_READ);

  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '25',
        ...(actionFilter.trim() ? { action: actionFilter.trim() } : {}),
      });
      const res = await apiRequest<PaginatedResponse<AuditLogDTO>>(`/audit-logs?${qs.toString()}`);
      setLogs(res.data);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [canRead, page, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (!canRead) {
    return <ForbiddenPage />;
  }

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Audit Log</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            Append-only history of security and administrative events.
          </p>
        </div>
      </div>

      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="fg-toolbar">
        <label htmlFor="audit-action-filter" className="sr-only">
          Filter by action
        </label>
        <input
          id="audit-action-filter"
          className="fg-input"
          style={{ maxWidth: 320 }}
          placeholder="Exact action (e.g. auth.login)"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
        />
      </div>

      {loading ? (
        <div className="fg-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : logs.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No matching audit entries</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Events appear here automatically when users sign in or sensitive actions run.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td className="fg-small">{formatIstDateTime(entry.createdAt)}</td>
                  <td style={{ fontWeight: 600 }}>{entry.action}</td>
                  <td>{entry.actorEmail ?? 'System / Unknown'}</td>
                  <td className="fg-small fg-muted">
                    {entry.targetType}
                    {entry.targetId ? ` · ${entry.targetId.slice(0, 8)}` : ''}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        entry.outcome === 'SUCCESS'
                          ? 'success'
                          : entry.outcome === 'DENIED'
                            ? 'warning'
                            : 'danger'
                      }
                      label={entry.outcome}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="fg-pagination">
          <button
            type="button"
            className="fg-btn"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="fg-small fg-muted">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="fg-btn"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
