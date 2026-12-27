import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@firstgear/shared';
import { todayIstIso } from '../src/api/client';
import { SchedulePage } from '../src/pages/SchedulePage';

const apiRequestMock = vi.fn();
const pushToastMock = vi.fn();

vi.mock('../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/client')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => apiRequestMock(...args),
  };
});

const mockHasPermission = (perm: string) =>
  perm === PERMISSIONS.LESSON_READ ||
  perm === PERMISSIONS.LESSON_SCHEDULE ||
  perm === PERMISSIONS.LESSON_RESCHEDULE ||
  perm === PERMISSIONS.LESSON_CANCEL ||
  perm === PERMISSIONS.INSTRUCTOR_READ ||
  perm === PERMISSIONS.VEHICLE_READ ||
  perm === PERMISSIONS.ATTENDANCE_RECORD;

const mockAuth = {
  session: {
    user: { id: 'u-1', fullName: 'Owner', roles: ['ADMIN'] },
  },
  isLoading: false,
  error: null,
  hasPermission: mockHasPermission,
  login: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
};

vi.mock('../src/auth/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

vi.mock('../src/components/Toast', () => ({
  useToast: () => ({ pushToast: pushToastMock }),
}));

describe('SchedulePage Dispatch Grid & Agenda separation and filters', () => {
  const today = todayIstIso();

  beforeEach(() => {
    apiRequestMock.mockReset();
    pushToastMock.mockReset();
    apiRequestMock.mockImplementation((path: string) => {
      if (path.startsWith('/lessons?')) {
        return Promise.resolve({
          data: [
            {
              id: 'lsn-1',
              learnerId: 'lrn-1',
              learnerName: 'Aarav Rao',
              learnerCode: 'FG26-1001',
              instructorId: 'inst-1',
              instructorName: 'Rajesh Pawar',
              vehicleId: 'veh-1',
              vehicleRegistration: 'MH-12-FG-1001',
              vehicleCategory: 'CAR',
              entitlementType: 'PRACTICAL',
              startsAt: `${today}T06:00:00+05:30`,
              endsAt: `${today}T06:45:00+05:30`,
              status: 'COMPLETED',
              sessionConsumed: true,
            },
            {
              id: 'lsn-2',
              learnerId: 'lrn-2',
              learnerName: 'Meera Joshi',
              learnerCode: 'FG26-1002',
              instructorId: 'inst-1',
              instructorName: 'Rajesh Pawar',
              vehicleId: 'veh-2',
              vehicleRegistration: 'MH-12-FG-2001',
              vehicleCategory: 'TWO_WHEELER',
              entitlementType: 'PRACTICAL',
              startsAt: `${today}T07:00:00+05:30`,
              endsAt: `${today}T07:30:00+05:30`,
              status: 'CANCELLED',
              sessionConsumed: false,
            },
          ],
          pagination: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
        });
      }
      if (path === '/instructors') {
        return Promise.resolve({
          data: [
            {
              id: 'inst-1',
              fullName: 'Rajesh Pawar',
              vehicleCategories: ['CAR', 'TWO_WHEELER'],
              isActive: true,
            },
          ],
        });
      }
      if (path === '/vehicles') {
        return Promise.resolve({
          data: [
            { id: 'veh-1', registrationNumber: 'MH-12-FG-1001', vehicleCategory: 'CAR' },
            { id: 'veh-2', registrationNumber: 'MH-12-FG-2001', vehicleCategory: 'TWO_WHEELER' },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('shows operating hours legend, readable cards in Grid mode, mutually exclusive Agenda mode, and working filters', async () => {
    const { container } = render(
      <MemoryRouter>
        <SchedulePage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(container.querySelector('.fg-desktop-only-grid')).toBeInTheDocument();
    });

    // Grid displays full vehicle registration, status labels, and operating hours legend
    expect(screen.getByText(/operating hours: 6:00 am–8:00 pm ist/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /aarav rao.*mh-12-fg-1001.*completed/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /meera joshi.*mh-12-fg-2001.*cancelled/i }),
    ).toBeInTheDocument();

    // Agenda wrapper is strictly scoped to mobile-only fallback while in grid mode
    expect(container.querySelector('.fg-mobile-only-agenda')).toBeInTheDocument();

    // Switch to Agenda -> desktop grid unmounts, only agenda renders
    fireEvent.click(screen.getByRole('button', { name: /^agenda$/i }));
    expect(container.querySelector('.fg-desktop-only-grid')).not.toBeInTheDocument();
    expect(container.querySelector('.fg-mobile-only-agenda')).not.toBeInTheDocument();
    expect(screen.getByText('Aarav Rao')).toBeInTheDocument();
    expect(screen.getByText('Meera Joshi')).toBeInTheDocument();

    // Filter by vehicle -> keeps only MH-12-FG-1001
    fireEvent.change(screen.getByLabelText(/filter by vehicle/i), {
      target: { value: 'veh-1' },
    });
    expect(screen.getByText('Aarav Rao')).toBeInTheDocument();
    expect(screen.queryByText('Meera Joshi')).not.toBeInTheDocument();

    // Clear filters -> both return
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(screen.getByText('Aarav Rao')).toBeInTheDocument();
    expect(screen.getByText('Meera Joshi')).toBeInTheDocument();
  });
});
