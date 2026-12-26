import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ScrollText,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { PERMISSIONS, ROLE_DISPLAY_NAMES } from '@firstgear/shared';
import { useAuth } from '../auth/AuthContext';

export function AppShell() {
  const { session, hasPermission, logout } = useAuth();
  const navigate = useNavigate();

  if (!session) return null;

  const primaryRole = session.user.roles[0];
  const roleLabel = primaryRole ? ROLE_DISPLAY_NAMES[primaryRole] : 'User';
  const branchName = session.branches[0]?.name ?? 'No branch assigned';

  const navItems = [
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
      to: '/instructors',
      label: 'Instructors',
      icon: UserCheck,
      show: hasPermission(PERMISSIONS.INSTRUCTOR_READ),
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

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="fg-shell">
      <aside className="fg-sidebar" aria-label="Main navigation">
        <div className="fg-brand">
          <span className="fg-brand-mark" aria-hidden="true">
            FG
          </span>
          <span>FirstGear</span>
        </div>

        <nav className="fg-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `fg-nav-item${isActive ? ' active' : ''}`}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="fg-small fg-muted" style={{ padding: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{branchName}</span>
          </div>
          <div style={{ marginTop: 4 }}>Phase 2 Core Records</div>
        </div>
      </aside>

      <div className="fg-main-wrap">
        <header className="fg-topbar">
          <div>
            <div style={{ fontWeight: 600 }}>{session.user.fullName}</div>
            <div className="fg-small fg-muted">
              {roleLabel} · {branchName}
            </div>
          </div>

          <button type="button" className="fg-btn" onClick={() => void handleLogout()}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </header>

        <main className="fg-main">
          <Outlet />
        </main>
      </div>

      <nav className="fg-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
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
