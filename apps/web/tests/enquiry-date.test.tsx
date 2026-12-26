import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@firstgear/shared';
import { todayIstIso } from '../src/api/client';
import { EnquiriesPage } from '../src/pages/EnquiriesPage';

const apiRequestMock = vi.fn();

vi.mock('../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/api/client')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => apiRequestMock(...args),
  };
});

const mockHasPermission = (perm: string) =>
  perm === PERMISSIONS.ENQUIRY_READ ||
  perm === PERMISSIONS.ENQUIRY_MANAGE ||
  perm === PERMISSIONS.COURSE_READ;

const mockAuth = {
  session: null,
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
  useToast: () => ({ pushToast: vi.fn() }),
}));

function shiftDaysIst(dateIso: string, delta: number): string {
  const dt = new Date(`${dateIso}T12:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

describe('EnquiriesPage follow-up date restriction', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    apiRequestMock.mockImplementation((path: string) => {
      if (path.startsWith('/enquiries?')) return Promise.resolve({ data: [] });
      if (path === '/courses') return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
  });

  it('sets min to today IST and blocks submitting a past follow-up date while keeping typed data', async () => {
    const today = todayIstIso();
    const yesterday = shiftDaysIst(today, -1);

    render(
      <MemoryRouter>
        <EnquiriesPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /new enquiry/i }));

    const nameInput = screen.getByLabelText(/full name/i);
    const phoneInput = screen.getByLabelText(/phone number/i);
    const dateInput = screen.getByLabelText(/follow-up date/i);

    expect(dateInput).toHaveAttribute('min', today);

    fireEvent.change(nameInput, { target: { value: 'Aarav Patel' } });
    fireEvent.change(phoneInput, { target: { value: '9876543210' } });
    fireEvent.change(dateInput, { target: { value: yesterday } });

    fireEvent.submit(dateInput.closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Follow-up date cannot be in the past.',
    );
    expect(nameInput).toHaveValue('Aarav Patel');
    expect(phoneInput).toHaveValue('9876543210');

    const postCalls = apiRequestMock.mock.calls.filter(
      ([path, opts]) =>
        path === '/enquiries' && (opts as { method?: string } | undefined)?.method === 'POST',
    );
    expect(postCalls).toHaveLength(0);
  });

  it('allows submitting today as follow-up date', async () => {
    const today = todayIstIso();

    render(
      <MemoryRouter>
        <EnquiriesPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /new enquiry/i }));

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Meera Joshi' } });
    fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '9876501234' } });
    fireEvent.change(screen.getByLabelText(/follow-up date/i), { target: { value: today } });

    fireEvent.submit(screen.getByLabelText(/follow-up date/i).closest('form')!);

    await waitFor(() => {
      const postCalls = apiRequestMock.mock.calls.filter(
        ([path, opts]) =>
          path === '/enquiries' && (opts as { method?: string } | undefined)?.method === 'POST',
      );
      expect(postCalls).toHaveLength(1);
    });
  });
});
