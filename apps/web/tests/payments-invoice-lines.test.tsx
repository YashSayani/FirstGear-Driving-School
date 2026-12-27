import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@firstgear/shared';
import { PaymentsPage } from '../src/pages/PaymentsPage';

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
  perm === PERMISSIONS.PAYMENT_READ || perm === PERMISSIONS.PAYMENT_RECORD_OFFLINE;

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
  useToast: () => ({ pushToast: pushToastMock }),
}));

describe('PaymentsPage Create Invoice plan auto-fill & OTHER_CHARGE', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    pushToastMock.mockReset();
    apiRequestMock.mockImplementation((path: string, opts?: { method?: string }) => {
      if (path === '/finance/summary') {
        return Promise.resolve({
          data: {
            billedPaise: 0,
            grossCollectedPaise: 0,
            refundedPaise: 0,
            netCollectedPaise: 0,
            outstandingPaise: 0,
            overdueInstallmentsCount: 0,
            overdueAmountPaise: 0,
            invoiceCount: 0,
            paymentCount: 0,
          },
        });
      }
      if (path.startsWith('/invoices?')) return Promise.resolve({ data: [] });
      if (path.startsWith('/learners?')) {
        return Promise.resolve({
          data: [
            { id: 'lrn-1', fullName: 'Aarav Rao', learnerCode: 'FG26-000101' },
          ],
        });
      }
      if (path === '/learners/lrn-1') {
        return Promise.resolve({
          data: {
            id: 'lrn-1',
            enrolments: [
              {
                id: 'enr-car',
                courseNameSnapshot: 'Car Learner',
                agreedPricePaise: 750_000,
                status: 'ACTIVE',
              },
              {
                id: 'enr-2w',
                courseNameSnapshot: 'Two-Wheeler',
                agreedPricePaise: 350_000,
                status: 'ACTIVE',
              },
            ],
          },
        });
      }
      if (path === '/invoices' && opts?.method === 'POST') {
        return Promise.resolve({
          data: { id: 'inv-1', invoiceNumber: 'FG-INV-001', learnerName: 'Aarav Rao' },
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('auto-fills school charge from selected enrolment plan and supports adding OTHER_CHARGE', async () => {
    render(
      <MemoryRouter>
        <PaymentsPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /create invoice/i }));
    fireEvent.change(await screen.findByLabelText(/^learner$/i), { target: { value: 'lrn-1' } });

    // First active plan auto-selected -> ₹7,500 school charge auto-filled
    await waitFor(() => {
      expect(screen.getByLabelText(/line 1 description/i)).toHaveValue('Car Learner training fee');
      expect(screen.getByLabelText(/line 1 amount in rupees/i)).toHaveValue(7500);
    });

    // Add an OTHER_CHARGE line
    fireEvent.click(screen.getByRole('button', { name: /add line/i }));
    fireEvent.change(screen.getByLabelText(/line 2 type/i), { target: { value: 'OTHER_CHARGE' } });
    fireEvent.change(screen.getByLabelText(/line 2 description/i), { target: { value: 'Study kit' } });
    fireEvent.change(screen.getByLabelText(/line 2 amount in rupees/i), { target: { value: '250' } });

    // Switching enrolment updates ONLY the School charge while keeping the Other charge line intact
    fireEvent.change(screen.getByLabelText(/enrolment/i), { target: { value: 'enr-2w' } });
    expect(screen.getByLabelText(/line 1 description/i)).toHaveValue('Two-Wheeler training fee');
    expect(screen.getByLabelText(/line 1 amount in rupees/i)).toHaveValue(3500);
    expect(screen.getByLabelText(/line 2 description/i)).toHaveValue('Study kit');
    expect(screen.getByLabelText(/line 2 amount in rupees/i)).toHaveValue(250);

    fireEvent.submit(screen.getByLabelText(/^learner$/i).closest('form')!);
    await waitFor(() => {
      const postCall = apiRequestMock.mock.calls.find(
        ([path, opts]) =>
          path === '/invoices' && (opts as { method?: string } | undefined)?.method === 'POST',
      );
      expect(postCall).toBeTruthy();
      expect((postCall![1] as { body: { lines: unknown[] } }).body.lines).toEqual([
        {
          lineType: 'SCHOOL_CHARGE',
          description: 'Two-Wheeler training fee',
          amountPaise: 350_000,
          taxRateBps: 0,
        },
        {
          lineType: 'OTHER_CHARGE',
          description: 'Study kit',
          amountPaise: 25_000,
          taxRateBps: 0,
        },
      ]);
    });
  });
});
