import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StatusBadge } from '../src/components/StatusBadge';
import { LoginPage } from '../src/pages/LoginPage';

vi.mock('../src/auth/AuthContext', () => ({
  useAuth: () => ({
    session: null,
    isLoading: false,
    error: null,
    hasPermission: () => false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  }),
}));

describe('web design system & login page', () => {
  it('renders StatusBadge with text label and decorative icon', () => {
    render(<StatusBadge tone="success" label="Active" />);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders accessible login form with labelled inputs', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /show password/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
  });
});
