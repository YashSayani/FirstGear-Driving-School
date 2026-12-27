import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DEFAULT_ROLE_PERMISSIONS, ROLES, type AuthSessionDTO } from '@firstgear/shared';
import { App } from '../src/App';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const PUBLIC_SITE_PAYLOAD = {
  data: {
    branchName: 'FirstGear Pune Main',
    cityRegion: 'Pune, Maharashtra',
    operatingHours: { start: '06:00', end: '20:00', timezone: 'Asia/Kolkata' },
    courses: [
      {
        code: 'TWO-WHEELER',
        name: 'Two-Wheeler',
        description: '10 scooter riding lessons of 30 minutes and a road-signs class.',
        vehicleCategory: 'TWO_WHEELER',
        basePricePaise: 350000,
        lessonDurationMinutes: 30,
      },
      {
        code: 'CAR-LEARNER',
        name: 'Car Learner',
        description: '20 dual-control car lessons (45 min), home pick-up, theory classes, and 4 simulator sessions.',
        vehicleCategory: 'CAR',
        basePricePaise: 750000,
        lessonDurationMinutes: 45,
      },
    ],
  },
};

const ADMIN_SESSION: AuthSessionDTO = {
  user: {
    id: 'user-admin-pub',
    email: 'admin@test.in',
    fullName: 'Owner Admin',
    phone: null,
    isActive: true,
    mustChangePassword: false,
    roles: [ROLES.ADMIN],
    branchIds: ['branch-1'],
    lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.ADMIN]],
  branches: [
    {
      id: 'branch-1',
      code: 'PUNE-MAIN',
      name: 'FirstGear Pune Main',
      timezone: 'Asia/Kolkata',
      isActive: true,
    },
  ],
  csrfToken: 'csrf-pub-admin-1234567890',
};

describe('Public landing page routing and enquiry flow', () => {
  let activeSession: AuthSessionDTO | null = null;
  let postEnquiryHandler: (body: unknown) => Response = () =>
    jsonResponse(
      { message: 'Thank you! Your enquiry has been received. Our team will contact you shortly.' },
      201,
    );
  let lastEnquiryBody: unknown = null;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    activeSession = null;
    lastEnquiryBody = null;
    postEnquiryHandler = () =>
      jsonResponse(
        { message: 'Thank you! Your enquiry has been received. Our team will contact you shortly.' },
        201,
      );

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
            : jsonResponse(
                { error: { code: 'UNAUTHENTICATED', message: 'Sign in', requestId: 'r1' } },
                401,
              );
        }
        if (url.endsWith('/public/site-info')) {
          return jsonResponse(PUBLIC_SITE_PAYLOAD, 200);
        }
        if (url.endsWith('/public/enquiries') && init?.method === 'POST') {
          lastEnquiryBody = init.body ? JSON.parse(String(init.body)) : null;
          return postEnquiryHandler(lastEnquiryBody);
        }
        if (url.includes('/notifications')) {
          return jsonResponse({ data: [], unreadCount: 0 });
        }
        if (url.includes('/reports/dashboard')) {
          return jsonResponse({
            data: {
              branchId: 'branch-1',
              dateIst: '2026-12-27',
              lessons: { total: 0, completed: 0, upcoming: 0, cancelled: 0, noShow: 0, disruptedPendingReview: 0, unassignedCount: 0 },
              enquiries: { total: 0, followUpsDueToday: 0, newCount: 0 },
              learners: { activeCount: 0, pendingDocumentsCount: 0 },
              finance: { totalBilledPaise: 0, totalCollectedPaise: 0, totalRefundedPaise: 0, netCollectedPaise: 0, outstandingPaise: 0, overdueCount: 0 },
              fleet: { totalVehicles: 0, availableCount: 0, maintenanceCount: 0, breakdownCount: 0, inactiveCount: 0, openIncidentsCount: 0 },
              rto: { totalCases: 0, testsPassed: 0, testsFailed: 0, testsScheduled: 0, firstAttemptTotal: 0, firstAttemptPassed: 0, firstAttemptPassRatePct: null },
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

  it('renders the public website at / without authentication and links to /login', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /your journey to confident driving starts here/i }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    const staffLoginLinks = screen.getAllByRole('link', { name: /staff login/i });
    expect(staffLoginLinks.length).toBeGreaterThan(0);
    expect(staffLoginLinks[0]).toHaveAttribute('href', '/login');
    expect(await screen.findByRole('heading', { name: 'Two-Wheeler' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Car Learner' })).toBeInTheDocument();
  });

  it('toggles FAQ accordion items and preselects a course in the enquiry form', async () => {
    render(<App />);
    await screen.findByRole('heading', { name: 'Two-Wheeler' });

    // FAQ accordion toggle
    const faqBtn = screen.getByRole('button', { name: /can i cancel or reschedule a lesson/i });
    expect(faqBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/cancelling 3 hours or more/i)).toBeInTheDocument();

    // Selecting a course pre-fills the enquiry form dropdown
    fireEvent.click(screen.getByRole('button', { name: /enquire about car learner/i }));
    const select = screen.getByLabelText(/course of interest/i) as HTMLSelectElement;
    expect(select.value).toBe('CAR-LEARNER');
  });

  it('validates Indian mobile & consent, submits enquiry, and shows success state', async () => {
    render(<App />);
    await screen.findByLabelText(/full name/i);

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Riya Deshmukh' } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /submit enquiry/i }));

    expect(
      await screen.findByText(/enter a valid 10-digit indian mobile number/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/please confirm permission/i)).toBeInTheDocument();

    // Fix inputs and submit
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /submit enquiry/i }));

    expect(await screen.findByRole('heading', { name: /enquiry received/i })).toBeInTheDocument();
    expect(lastEnquiryBody).toMatchObject({
      fullName: 'Riya Deshmukh',
      phone: '9876543210',
      consentGiven: true,
    });
  });

  it('shows server error state and preserves typed values on submission failure', async () => {
    postEnquiryHandler = () =>
      jsonResponse(
        { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait.', requestId: 'r2' } },
        429,
      );

    render(<App />);
    const nameInput = (await screen.findByLabelText(/full name/i)) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Vikram Joshi' } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9876501234' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /submit enquiry/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/too many requests/i);
    expect(nameInput.value).toBe('Vikram Joshi');
  });

  it('redirects an authenticated user from / straight to their role home', async () => {
    activeSession = ADMIN_SESSION;
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/admin'));
  });
});
