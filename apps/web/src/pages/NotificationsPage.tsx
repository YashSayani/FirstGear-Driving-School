import { useCallback, useEffect, useState } from 'react';
import { PERMISSIONS, type NotificationDTO } from '@firstgear/shared';
import { AlertCircle, Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/Brand';
import { StatusBadge } from '../components/StatusBadge';

export function NotificationsPage() {
  const { hasPermission } = useAuth();
  const canManageOutbox = hasPermission(PERMISSIONS.SETTINGS_MANAGE);

  const [inbox, setInbox] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [outbox, setOutbox] = useState<NotificationDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const res = await apiRequest<{ data: NotificationDTO[]; unreadCount: number }>('/notifications');
      setInbox(res.data);
      setUnreadCount(res.unreadCount);
      if (canManageOutbox) {
        const outRes = await apiRequest<{ data: NotificationDTO[] }>('/notifications/outbox');
        setOutbox(outRes.data);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load notifications.');
    }
  }, [canManageOutbox]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    await loadData();
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/mark-all-read', { method: 'POST' });
    setFeedback('All notifications marked read.');
    await loadData();
  };

  const retryOutbox = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/notifications/${id}/retry`, { method: 'POST' });
      setFeedback('Retry recorded (external providers remain unconfigured per OD-08).');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to retry delivery.');
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Alerts"
        title="Notifications"
        subtitle={`In-app inbox (${unreadCount} unread). External email, SMS, and WhatsApp channels stay queued until providers are configured (OD-08).`}
        actions={
          unreadCount > 0 ? (
            <button type="button" className="fg-btn" onClick={() => void markAllRead()}>
              <CheckCheck size={16} aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          ) : undefined
        }
      />

      {feedback && <div className="fg-alert fg-alert-success" role="status">{feedback}</div>}
      {error && (
        <div className="fg-alert fg-alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="fg-card" style={{ marginBottom: 24 }}>
        <h2 className="fg-h3" style={{ marginBottom: 12 }}>My Inbox</h2>
        {inbox.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 28 }}>
            <Bell size={24} className="fg-muted" aria-hidden="true" />
            <p className="fg-muted" style={{ marginTop: 8 }}>No notifications yet.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {inbox.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: 14,
                  borderRadius: 'var(--fg-radius)',
                  border: '1px solid var(--fg-border)',
                  background: n.readAt ? 'var(--fg-surface)' : 'var(--fg-primary-soft)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{n.title}</strong>
                    <StatusBadge tone="info" label={n.channel} />
                    <StatusBadge tone={n.readAt ? 'neutral' : 'warning'} label={n.deliveryStatus} />
                  </div>
                  <p className="fg-small" style={{ margin: '4px 0' }}>{n.message}</p>
                  <div className="fg-small fg-muted">{formatIstDateTime(n.createdAt)}</div>
                </div>
                {!n.readAt && (
                  <button type="button" className="fg-btn" onClick={() => void markRead(n.id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {canManageOutbox && (
        <div className="fg-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 className="fg-h3" style={{ margin: 0 }}>Delivery Outbox (Admin)</h2>
            <StatusBadge tone="warning" label="External providers pending (OD-08)" />
          </div>
          {outbox.length === 0 ? (
            <p className="fg-small fg-muted">No outbox events recorded yet.</p>
          ) : (
            <div className="fg-table-wrap">
              <table className="fg-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Channel</th>
                    <th>Status</th>
                    <th>Attempts</th>
                    <th>Error / Note</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {outbox.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.title}</strong><div className="fg-small fg-muted">{o.eventType}</div></td>
                      <td>{o.channel}</td>
                      <td>
                        <StatusBadge
                          tone={o.deliveryStatus === 'FAILED' ? 'danger' : o.deliveryStatus === 'PENDING' ? 'warning' : 'success'}
                          label={o.deliveryStatus}
                        />
                      </td>
                      <td>{o.attempts} / {o.maxAttempts}</td>
                      <td className="fg-small fg-muted">{o.lastError ?? '—'}</td>
                      <td>
                        {o.channel !== 'IN_APP' && o.attempts < o.maxAttempts && (
                          <button type="button" className="fg-btn" onClick={() => void retryOutbox(o.id)}>
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>Retry</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
