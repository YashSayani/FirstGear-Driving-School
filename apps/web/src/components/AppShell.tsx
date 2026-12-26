import { useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote,
  BarChart3,
  Bell,
  BookCheck,
  BookOpen,
  Calendar,
  Car,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileBadge,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MapPin,
  PanelLeft,
  ScrollText,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { PERMISSIONS, ROLE_DISPLAY_NAMES } from '@firstgear/shared';
import { useAuth } from '../auth/AuthContext';
import { Brand } from './Brand';

const ROUTE_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/enquiries': 'Enquiries',
  '/learners': 'Learners',
  '/schedule': 'Schedule',
  '/vehicles': 'Vehicles',
  '/payments': 'Payments & Billing',
  '/rto': 'RTO & Licences',
  '/theory': 'Theory Practice',
  '/notifications': 'Notifications',
  '/compensation': 'Compensation',
  '/reports': 'Reports & Exports',
  '/courses': 'Courses',
  '/instructors': 'Instructors',
  '/staff': 'Staff & Roles',
  '/audit-logs': 'Audit Log',
};

function getInitials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell() {
  const { session, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [compact, setCompact] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);

  if (!session) return null;

  const primaryRole = session.user.roles[0];
  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';
  const branchName = session.branches[0]?.name ?? 'No branch assigned';
  const initials = getInitials(session.user.fullName) || 'FG';

  const operationsNav = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, show: true },
    {
      to: '/enquiries',
      label: 'Enquiries',
      icon: ClipboardList,
      show: hasPermission(PERMISSIONS.ENQUIRY_READ),
    },
    {
      to: '/learners',
      label: 'Learners',
      icon: GraduationCap,
      show: hasPermission(PERMISSIONS.LEARNER_READ),
    },
    {
      to: '/courses',
      label: 'Courses',
      icon: BookOpen,
      show: hasPermission(PERMISSIONS.COURSE_READ),
    },
    {
      to: '/schedule',
      label: 'Schedule',
      icon: Calendar,
      show: hasPermission(PERMISSIONS.LESSON_READ),
    },
    {
      to: '/instructors',
      label: 'Instructors',
      icon: UserCheck,
      show: hasPermission(PERMISSIONS.INSTRUCTOR_READ),
    },
    {
      to: '/vehicles',
      label: 'Vehicles',
      icon: Car,
      show: hasPermission(PERMISSIONS.VEHICLE_READ),
    },
    {
      to: '/payments',
      label: 'Payments',
      icon: Wallet,
      show: hasPermission(PERMISSIONS.PAYMENT_READ),
    },
    {
      to: '/rto',
      label: 'RTO & Licences',
      icon: FileBadge,
      show: hasPermission(PERMISSIONS.LEARNER_READ),
    },
    {
      to: '/theory',
      label: 'Theory',
      icon: BookCheck,
      show: hasPermission(PERMISSIONS.COURSE_READ),
    },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      show: true,
    },
  ].filter((item) => item.show);

  const managementNav = [
    {
      to: '/compensation',
      label: 'Compensation',
      icon: Banknote,
      show: hasPermission(PERMISSIONS.COMPENSATION_READ),
    },
    {
      to: '/reports',
      label: 'Reports',
      icon: BarChart3,
      show: hasPermission(PERMISSIONS.REPORT_VIEW),
    },
    {
      to: '/staff',
      label: 'Staff & Roles',
      icon: Users,
      show: hasPermission(PERMISSIONS.USER_READ),
    },
    {
      to: '/audit-logs',
      label: 'Audit Log',
      icon: ScrollText,
      show: hasPermission(PERMISSIONS.AUDIT_READ),
    },
  ].filter((item) => item.show);

  const allNav = [...operationsNav, ...managementNav];
  const bottomNav = allNav.slice(0, 5);
  const currentTitle = location.pathname.startsWith('/learners/')
    ? 'Learner Profile'
    : (ROUTE_LABELS[location.pathname] ?? 'Workspace');

  const handleLogout = async () => {
    if (menuRef.current) menuRef.current.open = false;
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="fg-shell">
      <aside
        className={`fg-sidebar${compact ? ' compact' : ''}`}
        aria-label={`${roleLabel} workspace`}
      >
        <div className="fg-rail-header">
          <Brand compact={compact} darkSurface />
        </div>

        <nav className="fg-nav">
          {!compact && <p className="fg-nav-group-label">Operations</p>}
          {operationsNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={compact ? item.label : undefined}
                aria-label={item.label}
                className={({ isActive }) => `fg-nav-item${isActive ? ' active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" />
                {!compact && <span>{item.label}</span>}
              </NavLink>
            );
          })}

          {managementNav.length > 0 && (
            <>
              <div className="fg-nav-divider" />
              {!compact && <p className="fg-nav-group-label">Management</p>}
              {managementNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={compact ? item.label : undefined}
                    aria-label={item.label}
                    className={({ isActive }) => `fg-nav-item${isActive ? ' active' : ''}`}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {!compact && <span>{item.label}</span>}
                  </NavLink>
                );
              })}
            </>
          )}
        </nav>

        <div className="fg-rail-footer">
          <div className="fg-rail-branch-card">
            <span className="fg-rail-pin" aria-hidden="true">
              <MapPin size={16} />
            </span>
            {!compact && (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{branchName}</div>
                <div style={{ fontSize: 12, color: '#c6d9d6', marginTop: 2 }}>
                  Pune, Maharashtra · IST
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      <div className={`fg-main-wrap${compact ? ' compact' : ''}`}>
        <header className="fg-topbar">
          <div className="fg-topbar-left">
            <button
              type="button"
              className="fg-btn fg-btn-ghost fg-btn-icon"
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!compact}
              onClick={() => setCompact((c) => !c)}
              style={{ display: 'inline-flex' }}
            >
              <PanelLeft size={19} aria-hidden="true" />
            </button>

            <div className="fg-mobile-brand">
              <Brand compact darkSurface={false} />
            </div>

            <nav aria-label="Breadcrumb" className="fg-breadcrumb">
              <span className="fg-muted">Workspace</span>
              <ChevronRight size={14} className="fg-muted" aria-hidden="true" />
              <span aria-current="page" style={{ fontWeight: 600 }}>
                {currentTitle}
              </span>
            </nav>
          </div>

          <div className="fg-topbar-right">
            <span className="fg-badge fg-badge-info">{roleLabel}</span>

            <details ref={menuRef} className="fg-avatar-menu">
              <summary className="fg-avatar-summary" aria-label={`Account menu for ${session.user.fullName}`}>
                <span className="fg-avatar">{initials}</span>
                <ChevronDown size={14} className="fg-muted" aria-hidden="true" />
              </summary>
              <div className="fg-avatar-dropdown">
                <div
                  style={{
                    padding: '8px 12px 10px',
                    borderBottom: '1px solid var(--fg-border)',
                    marginBottom: 6,
                  }}
                >
                  <div style={{ fontWeight: 700 }}>{session.user.fullName}</div>
                  <div className="fg-small fg-muted">{session.user.email}</div>
                  <div className="fg-small fg-muted" style={{ marginTop: 2 }}>
                    {roleLabel} · {branchName}
                  </div>
                </div>
                <button
                  type="button"
                  className="fg-btn fg-btn-ghost"
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                  onClick={() => void handleLogout()}
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </details>
          </div>
        </header>

        <main className="fg-main">
          <Outlet />
        </main>
      </div>

      <nav className="fg-bottom-nav" aria-label="Mobile navigation">
        {bottomNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `fg-bottom-nav-item${isActive ? ' active' : ''}`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
