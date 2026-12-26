import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getRoleHomePath, ROLES, type RoleCode } from '@firstgear/shared';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { ToastProvider } from './components/Toast';
import { AuditLogPage } from './pages/AuditLogPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { ChooseWorkspacePage } from './pages/ChooseWorkspacePage';
import { CompensationPage } from './pages/CompensationPage';
import { CoursesPage } from './pages/CoursesPage';
import { DashboardPage } from './pages/DashboardPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { InstructorsPage } from './pages/InstructorsPage';
import { LearnerDetailPage } from './pages/LearnerDetailPage';
import { LearnersPage } from './pages/LearnersPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { RtoPage } from './pages/RtoPage';
import { SchedulePage } from './pages/SchedulePage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import { ForbiddenPage, NotFoundPage } from './pages/StatusPages';
import { TheoryPage } from './pages/TheoryPage';
import { VehicleDetailPage } from './pages/VehicleDetailPage';
import { VehiclesPage } from './pages/VehiclesPage';

function SessionLoadingCard() {
  return (
    <div className="fg-auth-layout" role="status" aria-live="polite" aria-label="Loading session">
      <div className="fg-card fg-auth-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="fg-skeleton" style={{ width: '50%' }} />
        <div className="fg-skeleton" />
      </div>
    </div>
  );
}

function SessionErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="fg-auth-layout" role="alert">
      <div className="fg-card fg-auth-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 className="fg-h2" style={{ margin: 0 }}>Could not verify your session</h1>
        <p className="fg-small fg-muted" style={{ margin: 0 }}>{message}</p>
        <button type="button" className="fg-btn fg-btn-primary" onClick={onRetry}>
          Retry
        </button>
      </div>
    </main>
  );
}

function RequireAuth({
  children,
  allowPasswordChangePending = false,
  allowWithoutWorkspaceChoice = false,
}: {
  children: ReactNode;
  allowPasswordChangePending?: boolean;
  allowWithoutWorkspaceChoice?: boolean;
}) {
  const { session, isLoading, error, needsWorkspaceChoice, refreshSession } = useAuth();

  if (isLoading) return <SessionLoadingCard />;
  if (error && !session) {
    return <SessionErrorCard message={error} onRetry={() => void refreshSession()} />;
  }
  if (!session) {
    // Never pass location.pathname via router state — deliberate sign-out clears return targets;
    // session expiry stores { userId, path } in sessionStorage only.
    return <Navigate to="/login" state={null} replace />;
  }
  if (session.user.mustChangePassword && !allowPasswordChangePending) {
    return <Navigate to="/change-password" replace />;
  }
  if (needsWorkspaceChoice && !allowWithoutWorkspaceChoice && !allowPasswordChangePending) {
    return <Navigate to="/choose-workspace" replace />;
  }

  return <>{children}</>;
}

function RoleHomeRedirect() {
  const { session, activeRole, needsWorkspaceChoice } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (needsWorkspaceChoice) return <Navigate to="/choose-workspace" replace />;
  return <Navigate to={getRoleHomePath(activeRole)} replace />;
}

function RequireRole({ role, children }: { role: RoleCode; children: ReactNode }) {
  const { session } = useAuth();
  if (!session || !session.user.roles.includes(role)) {
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route
              path="/change-password"
              element={
                <RequireAuth allowPasswordChangePending allowWithoutWorkspaceChoice>
                  <ChangePasswordPage />
                </RequireAuth>
              }
            />
            <Route
              path="/choose-workspace"
              element={
                <RequireAuth allowWithoutWorkspaceChoice>
                  <ChooseWorkspacePage />
                </RequireAuth>
              }
            />

            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route path="/" element={<RoleHomeRedirect />} />
              <Route
                path="/admin"
                element={
                  <RequireRole role={ROLES.ADMIN}>
                    <DashboardPage mode="ADMIN" />
                  </RequireRole>
                }
              />
              <Route
                path="/desk"
                element={
                  <RequireRole role={ROLES.RECEPTIONIST}>
                    <DashboardPage mode="RECEPTIONIST" />
                  </RequireRole>
                }
              />
              <Route
                path="/instructor"
                element={
                  <RequireRole role={ROLES.INSTRUCTOR}>
                    <DashboardPage mode="INSTRUCTOR" />
                  </RequireRole>
                }
              />
              <Route
                path="/home"
                element={
                  <RequireRole role={ROLES.LEARNER}>
                    <DashboardPage mode="LEARNER" />
                  </RequireRole>
                }
              />
              <Route
                path="/parent"
                element={
                  <RequireRole role={ROLES.PARENT}>
                    <DashboardPage mode="PARENT" />
                  </RequireRole>
                }
              />
              <Route path="/enquiries" element={<EnquiriesPage />} />
              <Route path="/learners" element={<LearnersPage />} />
              <Route path="/learners/:learnerId" element={<LearnerDetailPage />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/vehicles" element={<VehiclesPage />} />
              <Route path="/vehicles/:vehicleId" element={<VehicleDetailPage />} />
              <Route path="/payments" element={<PaymentsPage />} />
              <Route path="/rto" element={<RtoPage />} />
              <Route path="/theory" element={<TheoryPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/compensation" element={<CompensationPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/instructors" element={<InstructorsPage />} />
              <Route path="/staff" element={<StaffPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/audit-logs" element={<AuditLogPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
