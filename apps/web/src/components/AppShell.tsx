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
import { getRoleHomePath, PERMISSIONS, ROLE_DISPLAY_NAMES, ROLES } from '@firstgear/shared';
import { apiRequest } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Brand } from './Brand';
import { CommandPalette, type CommandItem } from './CommandPalette';

const ROUTE_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/admin': 'Dispatch Desk',
  '/desk': 'Front Desk',
  '/instructor': 'My Schedule',
  '/home': 'Learner Home',
  '/parent': 'Parent Overview',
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

const SIDEBAR_DEFAULT_WIDTH = 244;
const SIDEBAR_MIN_WIDTH = 180;
const SIDEBAR_MAX_WIDTH = 400;
const SIDEBAR_STORAGE_KEY = 'fg_sidebar_width';

function clampSidebarWidth(value: number): number {
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)));
}

function loadSavedSidebarWidth(): number {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (!raw) return SIDEBAR_DEFAULT_WIDTH;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampSidebarWidth(parsed) : SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

export function AppShell() {
  const { session, activeRole, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [compact, setCompact] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => loadSavedSidebarWidth());
  const [resizing, setResizing] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const menuRef = useRef<HTMLDetailsElement>(null);
  const widthRef = useRef(sidebarWidth);
  widthRef.current = sidebarWidth;

  const persistSidebarWidth = (next: number) => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (compact || e.button !== 0) return;
    e.preventDefault();
    setResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const next = clampSidebarWidth(moveEvent.clientX);
      setSidebarWidth(next);
    };

    const onPointerUp = () => {
      setResizing(false);
      persistSidebarWidth(widthRef.current);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (compact) return;
    const step = e.shiftKey ? 32 : 16;
    let next: number | null = null;
    if (e.key === 'ArrowLeft') next = clampSidebarWidth(sidebarWidth - step);
    else if (e.key === 'ArrowRight') next = clampSidebarWidth(sidebarWidth + step);
    else if (e.key === 'Home') next = SIDEBAR_MIN_WIDTH;
    else if (e.key === 'End') next = SIDEBAR_MAX_WIDTH;
    if (next !== null) {
      e.preventDefault();
      setSidebarWidth(next);
      persistSidebarWidth(next);
    }
  };

  const handleResizeReset = () => {
    if (compact) return;
    setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
    persistSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
  };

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

  const homePath = getRoleHomePath(activeRole ?? session?.user.roles[0] ?? null);

  const navGroups = useMemo(() => {
    const core = [
      { to: homePath, label: 'Home', icon: LayoutDashboard, show: true },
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
        show:
          hasPermission(PERMISSIONS.COURSE_READ) &&
          activeRole !== ROLES.RECEPTIONIST &&
          Boolean(
            session?.user.roles.some(
              (r) => r === ROLES.ADMIN || r === ROLES.INSTRUCTOR || r === ROLES.LEARNER,
            ),
          ),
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
  }, [activeRole, hasPermission, homePath, session?.user.roles]);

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

  const primaryRole = activeRole ?? session.user.roles[0];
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
    navigate('/login', { replace: true, state: null });
  };

  return (
    <div
      className={`fg-shell${resizing ? ' resizing' : ''}`}
      style={{ '--fg-sidebar-width': `${sidebarWidth}px` } as React.CSSProperties}
    >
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

        {!compact && (
          <div
            className="fg-sidebar-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            aria-valuemin={SIDEBAR_MIN_WIDTH}
            aria-valuemax={SIDEBAR_MAX_WIDTH}
            aria-valuenow={sidebarWidth}
            tabIndex={0}
            title="Drag to resize sidebar (double-click to reset)"
            onPointerDown={handleResizePointerDown}
            onDoubleClick={handleResizeReset}
            onKeyDown={handleResizeKeyDown}
          />
        )}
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
                {session.user.roles.length > 1 && (
                  <Link
                    to="/choose-workspace"
                    className="fg-btn fg-btn-ghost"
                    style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 4 }}
                    onClick={() => {
                      if (menuRef.current) menuRef.current.open = false;
                    }}
                  >
                    <LayoutDashboard size={16} aria-hidden="true" />
                    <span>Switch workspace</span>
                  </Link>
                )}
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
