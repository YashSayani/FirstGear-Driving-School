import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLES,
  type AuthSessionDTO,
  type RoleCode,
} from '@firstgear/shared';
import { App } from '../src/App';

function makeSession(
  id: string,
  email: string,
  fullName: string,
  roles: RoleCode[],
): AuthSessionDTO {
  const perms = Array.from(new Set(roles.flatMap((r) => [...DEFAULT_ROLE_PERMISSIONS[r]])));
  return {
    user: {
      id,
      email,
      fullName,
      phone: null,
      isActive: true,
      mustChangePassword: false,
      roles,
      branchIds: ['branch-1'],
      lastLoginAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    permissions: perms,
    branches: [
      {
        id: 'branch-1',
        code: 'PUNE-MAIN',
        name: 'FirstGear Pune Main',
        timezone: 'Asia/Kolkata',
        isActive: true,
      },
    ],
    csrfToken: `csrf-${id}-token-1234567890`,
  };
}

const INSTRUCTOR_SESSION = makeSession('user-inst', 'inst@test.in', 'Test Instructor', [ROLES.INSTRUCTOR]);
const ADMIN_SESSION = makeSession('user-admin', 'admin@test.in', 'Test Admin', [ROLES.ADMIN]);
const LEARNER_SESSION = makeSession('user-lrn', 'lrn@test.in', 'Test Learner', [ROLES.LEARNER]);
const PARENT_SESSION = makeSession('user-par', 'par@test.in', 'Test Parent', [ROLES.PARENT]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Sign-out and role-switch redirect integrity', () => {
  let activeSession: AuthSessionDTO | null = null;
  let nextLoginSession: AuthSessionDTO = INSTRUCTOR_SESSION;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    activeSession = null;
    nextLoginSession = INSTRUCTOR_SESSION;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/auth/session')) {
          return jsonResponse(
            activeSession
              ? { authenticated: true, session: activeSession }
              : { authenticated: false, session: null },
            200,
          );
        }
        if (url.endsWith('/auth/me')) {
          return activeSession
            ? jsonResponse(activeSession, 200)
            : jsonResponse({ error: { code: 'UNAUTHENTICATED', message: 'Sign in', requestId: 'r1' } }, 401);
        }
        if (url.endsWith('/auth/login')) {
          activeSession = nextLoginSession;
          return jsonResponse(activeSession, 200);
        }
        if (url.endsWith('/auth/logout')) {
          activeSession = null;
          return new Response(null, { status: 204 });
        }
        if (url.includes('/notifications')) {
          return jsonResponse({ data: [], unreadCount: 0 });
        }
        if (url.includes('/theory/questions')) {
          return jsonResponse({ data: [] });
        }
        if (url.includes('/theory/attempts')) {
          return jsonResponse({ data: [] });
        }
        if (url.includes('/home/instructor')) {
          return jsonResponse({
            data: { todayDateIst: '2026-12-27', instructorFound: true, nextLesson: null, todayLessons: [] },
          });
        }
        if (url.includes('/home/front-desk')) {
          return jsonResponse({
            data: {
              todayDateIst: '2026-12-27',
              todayLessons: [],
              followUpsDueCount: 0,
              followUpsDue: [],
              pendingDocumentsCount: 0,
              paymentsDueCount: 0,
              paymentsDueAmountPaise: 0,
              unassignedLessonsCount: 0,
              disruptedPendingReviewCount: 0,
            },
          });
        }
        if (url.includes('/home/learner')) {
          return jsonResponse({
            data: {
              enrolled: false,
              learner: null,
              nextLesson: null,
              enrolmentCount: 0,
              balances: [],
              pendingDocumentsCount: 0,
              rejectedDocumentsCount: 0,
              outstandingBalancePaise: 0,
              licenceStatus: null,
              licenceExpiryDate: null,
              licenceStepIndex: 0,
              canSelfBook: false,
            },
          });
        }
        if (url.includes('/home/parent')) {
          return jsonResponse({
            data: {
              status: 'NO_ACTIVE_LINK',
              children: [],
              selectedChild: null,
              nextLesson: null,
              attendance: null,
              recentProgress: [],
              sessionBalances: [],
              payments: null,
            },
          });
        }
        if (url.includes('/reports/overview')) {
          return jsonResponse({
            data: {
              generatedAt: '2026-12-27T00:00:00.000Z',
              timezone: 'Asia/Kolkata',
              operations: {
                lessonsToday: 0,
                upcomingLessons: 0,
                completedLessonsToday: 0,
                activeLeavesToday: 0,
                unavailableVehicles: 0,
                totalVehicles: 0,
                pendingEnquiries: 0,
                totalEnquiries: 0,
                convertedEnquiries: 0,
                enquiryConversionRatePct: null,
                activeLearners: 0,
                activeEnrolments: 0,
              },
              finance: {
                billedPaise: 0,
                grossCollectedPaise: 0,
                refundedPaise: 0,
                netCollectedPaise: 0,
                outstandingPaise: 0,
                overdueInstallmentsCount: 0,
                invoiceCount: 0,
                paymentCount: 0,
              },
              fleet: {
                maintenancePaise: 0,
                fuelPaise: 0,
                finesPaise: 0,
                totalOperatingCostPaise: 0,
                openIncidentsCount: 0,
              },
              rto: {
                totalCases: 0,
                testsPassed: 0,
                testsFailed: 0,
                testsScheduled: 0,
                firstAttemptTotal: 0,
                firstAttemptPassed: 0,
                firstAttemptPassRatePct: null,
              },
            },
          });
        }
        if (url.includes('/fleet/alerts')) {
          return jsonResponse({
            data: { expiringDocs: [], expiredDocs: [], openIncidentsCount: 0, unassignedFinesCount: 0 },
          });
        }
        return jsonResponse({ data: [] });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function signOutFromAppShell() {
    const btn = await screen.findByRole('button', { name: /sign out/i });
    fireEvent.click(btn);
    await screen.findByRole('heading', { name: /sign in to firstgear/i });
  }

  async function signInAs(email: string, session: AuthSessionDTO) {
    nextLoginSession = session;
    fireEvent.change(await screen.findByLabelText(/email address/i), { target: { value: email } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
  }

  it('BUG REPRO: Instructor opens /theory, signs out, Admin signs in -> Admin MUST land on /admin (not /theory)', async () => {
    activeSession = INSTRUCTOR_SESSION;
    window.localStorage.setItem('fg_lesson_draft:les-1', JSON.stringify({ recordNotes: 'PRIVATE DRAFT' }));
    window.sessionStorage.setItem('temp_filter', 'instructor-only');
    window.history.replaceState({}, '', '/theory');

    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    await signOutFromAppShell();

    // Drafts and sessionStorage cleared on sign-out
    expect(window.localStorage.getItem('fg_lesson_draft:les-1')).toBeNull();
    expect(window.sessionStorage.getItem('temp_filter')).toBeNull();

    await signInAs('admin@test.in', ADMIN_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/admin'));
  });

  it('Admin opens /theory, signs out, Instructor signs in -> Instructor lands on /instructor', async () => {
    activeSession = ADMIN_SESSION;
    window.history.replaceState({}, '', '/theory');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    await signOutFromAppShell();
    await signInAs('inst@test.in', INSTRUCTOR_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/instructor'));
  });

  it('Learner opens /theory, signs out, Parent signs in -> Parent lands on /parent', async () => {
    activeSession = LEARNER_SESSION;
    window.history.replaceState({}, '', '/theory');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    await signOutFromAppShell();
    await signInAs('par@test.in', PARENT_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/parent'));
  });

  it('Same user signing in again after deliberate sign-out lands on role home (not previous page)', async () => {
    activeSession = INSTRUCTOR_SESSION;
    window.history.replaceState({}, '', '/theory');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    await signOutFromAppShell();
    await signInAs('inst@test.in', INSTRUCTOR_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/instructor'));
  });

  it('Ignores stale ?redirect= and ?next= parameters after sign-out and sends user to role home', async () => {
    window.history.replaceState({}, '', '/login?redirect=%2Ftheory&next=%2Ftheory');
    render(<App />);
    await signInAs('admin@test.in', ADMIN_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/admin'));
  });

  it('Session expiry returns ONLY the same user ID to the previous page; a different user goes to role home', async () => {
    // 1. Same user ID resumes /theory after expiry
    activeSession = INSTRUCTOR_SESSION;
    window.history.replaceState({}, '', '/theory');
    const view1 = render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    activeSession = null;
    window.dispatchEvent(new CustomEvent('fg:session-expired'));
    await screen.findByRole('heading', { name: /sign in to firstgear/i });

    await signInAs('inst@test.in', INSTRUCTOR_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));
    view1.unmount();

    // 2. Different user ID (Admin) after Instructor expiry goes to /admin (NOT /theory)
    activeSession = INSTRUCTOR_SESSION;
    window.history.replaceState({}, '', '/theory');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    activeSession = null;
    window.dispatchEvent(new CustomEvent('fg:session-expired'));
    await screen.findByRole('heading', { name: /sign in to firstgear/i });

    await signInAs('admin@test.in', ADMIN_SESSION);
    await waitFor(() => expect(window.location.pathname).toBe('/admin'));
  });

  it('Two tabs: logout broadcast in another tab clears session and navigates to /login', async () => {
    activeSession = INSTRUCTOR_SESSION;
    window.localStorage.setItem('fg_lesson_draft:les-2', 'draft');
    window.history.replaceState({}, '', '/theory');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/theory'));

    activeSession = null;
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'fg_auth_logout_at', newValue: String(Date.now()) }),
    );
    await screen.findByRole('heading', { name: /sign in to firstgear/i });
    expect(window.localStorage.getItem('fg_lesson_draft:les-2')).toBeNull();
  });

  it('Stores last-used workspace strictly per user ID', async () => {
    const multiA = makeSession('user-m1', 'm1@test.in', 'Multi One', [ROLES.ADMIN, ROLES.INSTRUCTOR]);
    const multiB = makeSession('user-m2', 'm2@test.in', 'Multi Two', [ROLES.ADMIN, ROLES.INSTRUCTOR]);
    window.localStorage.setItem('fg_active_role:user-m1', ROLES.INSTRUCTOR);
    window.history.replaceState({}, '', '/login');

    render(<App />);
    await signInAs('m1@test.in', multiA);
    await waitFor(() => expect(window.location.pathname).toBe('/instructor'));

    await signOutFromAppShell();
    // Different multi-role user has no saved choice -> MUST see workspace chooser, NOT user-m1's choice
    await signInAs('m2@test.in', multiB);
    await waitFor(() => expect(window.location.pathname).toBe('/choose-workspace'));
  });
});
