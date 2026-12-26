import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@firstgear/shared';
import { LearnersPage } from '../src/pages/LearnersPage';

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
  perm === PERMISSIONS.LEARNER_READ || perm === PERMISSIONS.LEARNER_CREATE;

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

describe('LearnersPage registration with learner & guardian credentials', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
    pushToastMock.mockReset();
    apiRequestMock.mockImplementation((path: string, opts?: { method?: string }) => {
      if (path.startsWith('/learners?')) return Promise.resolve({ data: [] });
      if (path === '/learners' && opts?.method === 'POST') {
        return Promise.resolve({
          data: { id: 'lrn-new-1', learnerCode: 'FG26-100001' },
          portalAccountCreated: true,
          guardianAccountCreated: true,
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('validates credentials and submits optional learner and guardian login accounts with payments off by default', async () => {
    render(
      <MemoryRouter>
        <LearnersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /register learner/i }));

    fireEvent.change(screen.getByLabelText(/^full name$/i), { target: { value: 'Diya Deshmukh' } });
    fireEvent.change(screen.getByLabelText(/^phone number$/i), { target: { value: '9822112233' } });

    fireEvent.click(screen.getByLabelText(/create learner login id/i));
    fireEvent.click(screen.getByLabelText(/add parent \/ guardian login id/i));

    const payToggle = screen.getByLabelText(/allow parent \/ guardian to view payments/i);
    expect(payToggle).not.toBeChecked();

    fireEvent.change(screen.getByLabelText(/learner login email/i), {
      target: { value: 'diya@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/learner temporary password/i), {
      target: { value: 'short' },
    });
    fireEvent.change(screen.getByLabelText(/parent \/ guardian name/i), {
      target: { value: 'Suresh Deshmukh' },
    });
    fireEvent.change(screen.getByLabelText(/parent \/ guardian login email/i), {
      target: { value: 'diya@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/parent \/ guardian temporary password/i), {
      target: { value: 'ParentPass123' },
    });
    fireEvent.change(screen.getByLabelText(/consent note/i), {
      target: { value: 'Signed at desk' },
    });

    // Weak learner password rejected client-side without losing data
    fireEvent.submit(screen.getByLabelText(/^full name$/i).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 10 characters/i);
    expect(screen.getByLabelText(/^full name$/i)).toHaveValue('Diya Deshmukh');

    // Same email rejected client-side
    fireEvent.change(screen.getByLabelText(/learner temporary password/i), {
      target: { value: 'LearnerPass123' },
    });
    fireEvent.submit(screen.getByLabelText(/^full name$/i).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent(/must be different/i);

    // Fix guardian email and submit
    fireEvent.change(screen.getByLabelText(/parent \/ guardian login email/i), {
      target: { value: 'suresh@example.com' },
    });
    fireEvent.submit(screen.getByLabelText(/^full name$/i).closest('form')!);

    await waitFor(() => {
      const postCall = apiRequestMock.mock.calls.find(
        ([path, opts]) =>
          path === '/learners' && (opts as { method?: string } | undefined)?.method === 'POST',
      );
      expect(postCall).toBeTruthy();
      expect((postCall![1] as { body: Record<string, unknown> }).body).toMatchObject({
        fullName: 'Diya Deshmukh',
        phone: '9822112233',
        portalAccount: {
          email: 'diya@example.com',
          password: 'LearnerPass123',
        },
        guardianAccount: {
          fullName: 'Suresh Deshmukh',
          email: 'suresh@example.com',
          password: 'ParentPass123',
          relationship: 'Parent',
          canViewPayments: false,
          consentNotes: 'Signed at desk',
        },
      });
    });

    expect(pushToastMock).toHaveBeenCalledWith(
      'success',
      expect.stringContaining('learner login and parent / guardian login'),
    );
  });
});
