import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { ToastProvider } from './components/Toast';
import { AuditLogPage } from './pages/AuditLogPage';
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
import { NotFoundPage } from './pages/StatusPages';
import { TheoryPage } from './pages/TheoryPage';
import { VehicleDetailPage } from './pages/VehicleDetailPage';
import { VehiclesPage } from './pages/VehiclesPage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="fg-auth-layout" role="status" aria-live="polite">
        <div className="fg-card fg-auth-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="fg-skeleton" style={{ width: '50%' }} />
          <div className="fg-skeleton" />
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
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
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route path="/" element={<DashboardPage />} />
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
