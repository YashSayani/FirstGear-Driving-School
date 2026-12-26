import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  Menu,
  PanelLeft,
  ScrollText,
  Search,
  Settings,
  UserCheck,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { PERMISSIONS, ROLE_DISPLAY_NAMES } from '@firstgear/shared';
import { apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Brand } from './Brand';
import { CommandPalette, type CommandItem } from './CommandPalette';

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
  '/settings': 'School Settings',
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
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const menuRef = useRef<HTMLDetailsElement>(null);

  // Live online/offline state banner
  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Ctrl+K / Cmd+K quick-navigation shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Refresh unread notification badge on mount & route navigation
  useEffect(() => {
    if (!session) return;
    let active = true;
    void apiRequest<{ unreadCount: number }>('/notifications')
      .then((res) => {
        if (active) setUnreadCount(res.unreadCount ?? 0);
      })
      .catch(() => {
        // Silent fallback — never block shell rendering
      });
    return () => {
      active = false;
    };
  }, [session, location.pathname]);

  // Close mobile More sheet on navigation
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  const navGroups = useMemo(() => {
    const core = [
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
        to: '/schedule',
        label: 'Schedule',
        icon: Calendar,
        show: hasPermission(PERMISSIONS.LESSON_READ),
      },
    ].filter((i) => i.show);

    const training = [
      {
        to: '/courses',
        label: 'Courses',
        icon: BookOpen,
        show: hasPermission(PERMISSIONS.COURSE_READ),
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
    ].filter((i) => i.show);

    const finance = [
      {
        to: '/payments',
        label: 'Payments',
        icon: Wallet,
        show: hasPermission(PERMISSIONS.PAYMENT_READ),
      },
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
    ].filter((i) => i.show);

    const system = [
      { to: '/notifications', label: 'Notifications', icon: Bell, show: true },
      {
        to: '/staff',
        label: 'Staff & Roles',
        icon: Users,
        show: hasPermission(PERMISSIONS.USER_READ),
      },
      {
        to: '/settings',
        label: 'Settings',
        icon: Settings,
        show: hasPermission(PERMISSIONS.SETTINGS_READ),
      },
      {
        to: '/audit-logs',
        label: 'Audit Log',
        icon: ScrollText,
        show: hasPermission(PERMISSIONS.AUDIT_READ),
      },
    ].filter((i) => i.show);

    return [
      { label: 'Core', items: core },
      { label: 'Training & Fleet', items: training },
      { label: 'Finance & Staff', items: finance },
      { label: 'System', items: system },
    ].filter((g) => g.items.length > 0);
  }, [hasPermission]);

  const commandItems = useMemo<CommandItem[]>(
    () =>
      navGroups.flatMap((group) =>
        group.items.map((item) => ({
          to: item.to,
          label: item.label,
          group: group.label,
          icon: item.icon,
        })),
      ),
    [navGroups],
  );

  if (!session) return null;

  const primaryRole = session.user.roles[0];
  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';
  const branchName = session.branches[0]?.name ?? 'No branch assigned';
  const initials = getInitials(session.user.fullName) || 'FG';

  const allNav = commandItems;
  const hasOverflowMobileNav = allNav.length > 5;
  const bottomNav = hasOverflowMobileNav ? allNav.slice(0, 4) : allNav;

  const currentTitle = location.pathname.startsWith('/learners/')
    ? 'Learner Profile'
    : location.pathname.startsWith('/vehicles/')
      ? 'Vehicle Details'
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
          {navGroups.map((group, idx) => (
            <div key={group.label}>
              {idx > 0 && <div className="fg-nav-divider" />}
              {!compact && <p className="fg-nav-group-label">{group.label}</p>}
              {group.items.map((item) => {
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
            </div>
          ))}
        </nav>

        <div className="fg-rail-footer">
          <div className="fg-rail-branch-card">
            <span className="fg-rail-pin" aria-hidden="true">
              <MapPin size={16} />
            </span>
            {!compact && (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{branchName}</div>
                <div style={{ fontSize: 12, color: 'var(--fg-rail-text)', marginTop: 2 }}>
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
            <button
              type="button"
              className="fg-topbar-search-btn"
              aria-label="Quick jump to page"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={15} aria-hidden="true" />
              <span className="fg-topbar-search-label">Quick jump…</span>
              <kbd className="fg-kbd">Ctrl K</kbd>
            </button>

            <Link
              to="/notifications"
              className="fg-btn fg-btn-ghost fg-btn-icon fg-bell-btn"
              aria-label={
                unreadCount > 0
                  ? `Notifications (${unreadCount} unread)`
                  : 'Notifications'
              }
            >
              <Bell size={19} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="fg-bell-badge" aria-hidden="true">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <span className="fg-badge fg-badge-info">{roleLabel}</span>

            <details ref={menuRef} className="fg-avatar-menu">
              <summary
                className="fg-avatar-summary"
                aria-label={`Account menu for ${session.user.fullName}`}
              >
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

        {isOffline && (
          <div className="fg-offline-banner" role="alert">
            <WifiOff size={16} aria-hidden="true" />
            <span>You are offline. Bookings and payments cannot be saved until you reconnect.</span>
          </div>
        )}

        <main className="fg-main">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav with "More" drawer so EVERY permitted route is reachable at 390px */}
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
        {hasOverflowMobileNav && (
          <button
            type="button"
            className={`fg-bottom-nav-item${moreOpen ? ' active' : ''}`}
            aria-label="More navigation links"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
            style={{ border: 'none', background: 'transparent' }}
          >
            <Menu size={18} aria-hidden="true" />
            <span>More</span>
          </button>
        )}
      </nav>

      {moreOpen && (
        <div
          className="fg-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="All navigation links"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="fg-sheet fg-modal-animate">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="fg-h3">All sections</h2>
              <button
                type="button"
                className="fg-btn fg-btn-ghost fg-btn-icon"
                aria-label="Close navigation menu"
                onClick={() => setMoreOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="fg-sheet-grid">
              {allNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => `fg-sheet-link${isActive ? ' active' : ''}`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={commandItems}
      />
    </div>
  );
}
