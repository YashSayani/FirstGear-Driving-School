import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  PERMISSIONS,
  ROLE_DISPLAY_NAMES,
  ROLES,
  STAFF_ROLE_CODES,
  type PaginatedResponse,
  type UserDTO,
} from '@firstgear/shared';
import { AlertCircle, Plus, Search } from 'lucide-react';
import { ApiClientError, apiRequest, formatIstDateTime } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ForbiddenPage } from './StatusPages';

export function StaffPage() {
  const { session, hasPermission, refreshSession } = useAuth();
  const canRead = hasPermission(PERMISSIONS.USER_READ);
  const canEditProfile = hasPermission(PERMISSIONS.USER_MANAGE);
  const canManage =
    hasPermission(PERMISSIONS.USER_MANAGE) && hasPermission(PERMISSIONS.ROLE_ASSIGN);

  const [users, setUsers] = useState<UserDTO[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create modal state
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState<(typeof STAFF_ROLE_CODES)[number]>(ROLES.RECEPTIONIST);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Confirm status dialog state
  const [statusTarget, setStatusTarget] = useState<UserDTO | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  // Edit staff profile & role dialog state
  const [editTarget, setEditTarget] = useState<UserDTO | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRoleCode, setEditRoleCode] =
    useState<(typeof STAFF_ROLE_CODES)[number]>(ROLES.RECEPTIONIST);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  const loadUsers = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await apiRequest<PaginatedResponse<UserDTO>>(`/users?${qs.toString()}`);
      setUsers(res.data);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load staff accounts.',
      );
    } finally {
      setLoading(false);
    }
  }, [canRead, page, search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  if (!canRead) {
    return <ForbiddenPage />;
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const branchId = session?.branches[0]?.id;
    if (!branchId) {
      setFormError('No active branch is assigned to your account.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: {
          fullName,
          email,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          password,
          roleCode,
          branchIds: [branchId],
        },
      });
      setShowCreate(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setFeedback('Staff account created successfully.');
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError('Unable to create staff account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (user: UserDTO) => {
    setEditTarget(user);
    setEditFullName(user.fullName);
    setEditPhone(user.phone ?? '');
    const firstRole = user.roles.find((r): r is (typeof STAFF_ROLE_CODES)[number] =>
      (STAFF_ROLE_CODES as readonly string[]).includes(r),
    );
    setEditRoleCode(firstRole ?? ROLES.RECEPTIONIST);
    setEditError(null);
    setEditFieldErrors({});
  };

  const handleSaveEdit = async (e: FormEvent) => {
    if (!editTarget) return;
    e.preventDefault();
    setEditBusy(true);
    setEditError(null);
    setEditFieldErrors({});

    try {
      const nextName = editFullName.trim();
      const nextPhone = editPhone.trim() ? editPhone.trim() : null;
      const profileChanged =
        nextName !== editTarget.fullName || nextPhone !== (editTarget.phone ?? null);
      const currentRole = editTarget.roles[0];
      const roleChanged =
        canManage &&
        editTarget.id !== session?.user.id &&
        editRoleCode !== currentRole;

      if (!profileChanged && !roleChanged) {
        setEditTarget(null);
        return;
      }

      if (profileChanged) {
        await apiRequest(`/users/${editTarget.id}`, {
          method: 'PATCH',
          body: { fullName: nextName, phone: nextPhone },
        });
      }

      if (roleChanged) {
        await apiRequest(`/users/${editTarget.id}/role`, {
          method: 'PATCH',
          body: { roleCode: editRoleCode },
        });
      }

      setFeedback(
        roleChanged
          ? `${nextName}'s profile and role were updated. Active sessions were signed out for security.`
          : `${nextName}'s profile was updated.`,
      );
      const editedSelf = editTarget.id === session?.user.id;
      setEditTarget(null);
      await loadUsers();
      if (editedSelf) {
        await refreshSession();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setEditError(err.message);
        setEditFieldErrors(err.fieldErrors ?? {});
      } else {
        setEditError('Unable to update staff profile.');
      }
    } finally {
      setEditBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    setStatusBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const nextActive = !statusTarget.isActive;
      await apiRequest(`/users/${statusTarget.id}/status`, {
        method: 'PATCH',
        body: {
          isActive: nextActive,
          ...(statusReason.trim() ? { reason: statusReason.trim() } : {}),
        },
      });
      setFeedback(
        nextActive
          ? `${statusTarget.fullName} has been reactivated.`
          : `${statusTarget.fullName} has been deactivated and signed out of all active sessions.`,
      );
      setStatusTarget(null);
      setStatusReason('');
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to update account status.',
      );
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div>
      <div className="fg-page-header">
        <div>
          <h1 className="fg-h1">Staff &amp; Roles</h1>
          <p className="fg-muted" style={{ margin: '4px 0 0' }}>
            Create, review, and deactivate accounts within your authorized branch scope.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className="fg-btn fg-btn-primary"
            onClick={() => {
              setFormError(null);
              setFieldErrors({});
              setShowCreate(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add staff</span>
          </button>
        )}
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

      <div className="fg-toolbar">
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
          <label htmlFor="staff-search" className="sr-only">
            Search staff
          </label>
          <Search
            size={16}
            aria-hidden="true"
            style={{ position: 'absolute', left: 12, top: 14, color: 'var(--fg-text-muted)' }}
          />
          <input
            id="staff-search"
            className="fg-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search by name, email, or phone…"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
      </div>

      {loading ? (
        <div className="fg-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '40%' }} />
          <div className="fg-skeleton" />
          <div className="fg-skeleton" />
        </div>
      ) : users.length === 0 ? (
        <div className="fg-card">
          <h2 className="fg-h3">No accounts found</h2>
          <p className="fg-muted" style={{ marginBottom: 0 }}>
            Try adjusting your search or create a new staff account.
          </p>
        </div>
      ) : (
        <div className="fg-table-wrap">
          <table className="fg-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                {canEditProfile && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === session?.user.id;
                return (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.fullName}</td>
                    <td>{u.email}</td>
                    <td className="fg-small fg-muted">{u.phone ?? '—'}</td>
                    <td>
                      {u.roles.map((r) => ROLE_DISPLAY_NAMES[r]).join(', ') || 'Unassigned'}
                    </td>
                    <td>
                      <StatusBadge
                        tone={u.isActive ? 'success' : 'danger'}
                        label={u.isActive ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="fg-small fg-muted">
                      {u.lastLoginAt ? formatIstDateTime(u.lastLoginAt) : 'Never'}
                    </td>
                    {canEditProfile && (
                      <td>
                        <div className="fg-row-actions">
                          <button
                            type="button"
                            className="fg-btn"
                            onClick={() => openEditModal(u)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="fg-btn"
                            disabled={isSelf && u.isActive}
                            onClick={() => {
                              setStatusReason('');
                              setStatusTarget(u);
                            }}
                          >
                            {u.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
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

      {showCreate && (
        <div className="fg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="create-staff-title">
          <div className="fg-card fg-modal">
            <h2 id="create-staff-title" className="fg-h2" style={{ marginBottom: 16 }}>
              Add staff account
            </h2>

            {formError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleCreate(e)} noValidate>
              <div className="fg-field">
                <label className="fg-label" htmlFor="staff-name">
                  Full name
                </label>
                <input
                  id="staff-name"
                  className="fg-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                />
                {fieldErrors.fullName && <span className="fg-field-error">{fieldErrors.fullName}</span>}
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="staff-email">
                  Email address
                </label>
                <input
                  id="staff-email"
                  className="fg-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.email)}
                />
                {fieldErrors.email && <span className="fg-field-error">{fieldErrors.email}</span>}
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="staff-phone">
                  Phone (optional)
                </label>
                <input
                  id="staff-phone"
                  className="fg-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.phone)}
                />
                {fieldErrors.phone && <span className="fg-field-error">{fieldErrors.phone}</span>}
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="staff-role">
                  Role
                </label>
                <select
                  id="staff-role"
                  className="fg-select"
                  value={roleCode}
                  onChange={(e) =>
                    setRoleCode(e.target.value as (typeof STAFF_ROLE_CODES)[number])
                  }
                >
                  {STAFF_ROLE_CODES.map((code) => (
                    <option key={code} value={code}>
                      {ROLE_DISPLAY_NAMES[code]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="staff-password">
                  Temporary password
                </label>
                <input
                  id="staff-password"
                  className="fg-input"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                />
                {fieldErrors.password && <span className="fg-field-error">{fieldErrors.password}</span>}
              </div>

              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button
                  type="button"
                  className="fg-btn"
                  disabled={submitting}
                  onClick={() => setShowCreate(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating…' : 'Create account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editTarget && (
        <div
          className="fg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-staff-title"
        >
          <div className="fg-card fg-modal">
            <h2 id="edit-staff-title" className="fg-h2" style={{ marginBottom: 4 }}>
              Edit staff profile
            </h2>
            <p className="fg-small fg-muted" style={{ margin: '0 0 16px' }}>
              {editTarget.email}
            </p>

            {editError && (
              <div className="fg-alert fg-alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSaveEdit(e)} noValidate>
              <div className="fg-field">
                <label className="fg-label" htmlFor="edit-staff-name">
                  Full name
                </label>
                <input
                  id="edit-staff-name"
                  className="fg-input"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  aria-invalid={Boolean(editFieldErrors.fullName)}
                />
                {editFieldErrors.fullName && (
                  <span className="fg-field-error">{editFieldErrors.fullName}</span>
                )}
              </div>

              <div className="fg-field">
                <label className="fg-label" htmlFor="edit-staff-phone">
                  Phone (optional)
                </label>
                <input
                  id="edit-staff-phone"
                  className="fg-input"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  aria-invalid={Boolean(editFieldErrors.phone)}
                />
                {editFieldErrors.phone && (
                  <span className="fg-field-error">{editFieldErrors.phone}</span>
                )}
              </div>

              {canManage && (
                <div className="fg-field">
                  <label className="fg-label" htmlFor="edit-staff-role">
                    Role
                  </label>
                  <select
                    id="edit-staff-role"
                    className="fg-select"
                    value={editRoleCode}
                    disabled={editTarget.id === session?.user.id}
                    onChange={(e) =>
                      setEditRoleCode(e.target.value as (typeof STAFF_ROLE_CODES)[number])
                    }
                  >
                    {STAFF_ROLE_CODES.map((code) => (
                      <option key={code} value={code}>
                        {ROLE_DISPLAY_NAMES[code]}
                      </option>
                    ))}
                  </select>
                  <span className="fg-small fg-muted">
                    {editTarget.id === session?.user.id
                      ? 'You cannot change your own Admin role.'
                      : 'Changing role signs the user out of all active sessions immediately.'}
                  </span>
                </div>
              )}

              <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                <button
                  type="button"
                  className="fg-btn"
                  disabled={editBusy}
                  onClick={() => setEditTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="fg-btn fg-btn-primary" disabled={editBusy}>
                  {editBusy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {statusTarget && (
        <div
          className="fg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-dialog-title"
        >
          <div className="fg-card fg-modal">
            <h2 id="status-dialog-title" className="fg-h2">
              {statusTarget.isActive ? 'Deactivate account?' : 'Reactivate account?'}
            </h2>
            <p className="fg-muted" style={{ marginTop: 8 }}>
              {statusTarget.isActive
                ? `${statusTarget.fullName} will be immediately signed out of all active sessions and blocked from signing in. Historical records will be preserved.`
                : `${statusTarget.fullName} will regain access to sign in with their existing role.`}
            </p>

            <div className="fg-field">
              <label className="fg-label" htmlFor="status-reason">
                Reason (optional)
              </label>
              <input
                id="status-reason"
                className="fg-input"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
              />
            </div>

            <div className="fg-row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                type="button"
                className="fg-btn"
                disabled={statusBusy}
                onClick={() => setStatusTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`fg-btn ${statusTarget.isActive ? 'fg-btn-danger' : 'fg-btn-primary'}`}
                disabled={statusBusy}
                onClick={() => void handleToggleStatus()}
              >
                {statusBusy
                  ? 'Saving…'
                  : statusTarget.isActive
                    ? 'Confirm deactivate'
                    : 'Confirm reactivate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
