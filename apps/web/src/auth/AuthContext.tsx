import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthSessionDTO, LoginInput, PermissionCode } from '@firstgear/shared';
import { ApiClientError, apiRequest, setCsrfToken } from '../api/client';

interface AuthContextValue {
  session: AuthSessionDTO | null;
  isLoading: boolean;
  error: string | null;
  hasPermission: (permission: PermissionCode) => boolean;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSessionDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setError(null);
    try {
      const data = await apiRequest<AuthSessionDTO>('/auth/me');
      setCsrfToken(data.csrfToken);
      setSession(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setCsrfToken(null);
        setSession(null);
      } else {
        setCsrfToken(null);
        setSession(null);
        setError(err instanceof Error ? err.message : 'Unable to verify session.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (input: LoginInput) => {
    const data = await apiRequest<AuthSessionDTO>('/auth/login', {
      method: 'POST',
      body: input,
    });
    setCsrfToken(data.csrfToken);
    setSession(data);
    setError(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
      setSession(null);
    }
  }, []);

  const hasPermission = useCallback(
    (permission: PermissionCode) => Boolean(session?.permissions.includes(permission)),
    [session],
  );

  const value = useMemo(
    () => ({
      session,
      isLoading,
      error,
      hasPermission,
      login,
      logout,
      refreshSession,
    }),
    [session, isLoading, error, hasPermission, login, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
