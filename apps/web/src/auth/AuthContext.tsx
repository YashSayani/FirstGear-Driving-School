import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  isSafeInternalPath,
  resolveActiveRole,
  type AuthSessionDTO,
  type LoginInput,
  type PermissionCode,
  type RoleCode,
} from '@firstgear/shared';
import { ApiClientError, apiRequest, setCsrfToken } from '../api/client';

const EXPIRY_RETURN_KEY = 'fg_expiry_return';
const LOGOUT_BROADCAST_KEY = 'fg_auth_logout_at';
const DRAFT_PREFIX = 'fg_lesson_draft:';

function roleStorageKey(userId: string): string {
  return `fg_active_role:${userId}`;
}

function readSavedRole(userId: string): string | null {
  try {
    return window.localStorage.getItem(roleStorageKey(userId));
  } catch {
    return null;
  }
}

function saveRole(userId: string, role: RoleCode): void {
  try {
    window.localStorage.setItem(roleStorageKey(userId), role);
  } catch {
    // Ignore storage quota errors
  }
}

function clearUserDraftsAndTransientState(): void {
  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore storage errors
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DRAFT_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function saveExpiryReturn(userId: string, path: string): void {
  if (!isSafeInternalPath(path)) return;
  try {
    window.sessionStorage.setItem(EXPIRY_RETURN_KEY, JSON.stringify({ userId, path }));
  } catch {
    // Ignore storage errors
  }
}

function consumeExpiryReturnForUser(userId: string): string | null {
  try {
    const raw = window.sessionStorage.getItem(EXPIRY_RETURN_KEY);
    window.sessionStorage.removeItem(EXPIRY_RETURN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: unknown; path?: unknown };
    if (parsed.userId !== userId || typeof parsed.path !== 'string') return null;
    return isSafeInternalPath(parsed.path) ? parsed.path : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  session: AuthSessionDTO | null;
  activeRole: RoleCode | null;
  needsWorkspaceChoice: boolean;
  isLoading: boolean;
  error: string | null;
  hasPermission: (permission: PermissionCode) => boolean;
  setActiveRole: (role: RoleCode) => void;
  login: (input: LoginInput) => Promise<{ session: AuthSessionDTO; returnPath: string | null }>;
  logout: () => Promise<void>;
  updateSession: (next: AuthSessionDTO) => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSessionDTO | null>(null);
  const [activeRole, setActiveRoleState] = useState<RoleCode | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastUserIdRef = useRef<string | null>(null);
  const deliberateLogoutRef = useRef(false);
  const didInitSessionRef = useRef(false);

  const applySession = useCallback((data: AuthSessionDTO) => {
    deliberateLogoutRef.current = false;
    lastUserIdRef.current = data.user.id;
    setCsrfToken(data.csrfToken);
    setSession(data);
    // Active role is ALWAYS validated strictly against server-returned roles & stored per user ID
    const saved = readSavedRole(data.user.id);
    setActiveRoleState(resolveActiveRole(data.user.roles, saved));
  }, []);

  const clearClientAuthState = useCallback((broadcast: boolean) => {
    deliberateLogoutRef.current = true;
    lastUserIdRef.current = null;
    clearUserDraftsAndTransientState();
    if (broadcast) {
      try {
        window.localStorage.setItem(LOGOUT_BROADCAST_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
    }
    setCsrfToken(null);
    setSession(null);
    setActiveRoleState(null);
    setError(null);
  }, []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const probe = await apiRequest<{ authenticated: boolean; session: AuthSessionDTO | null }>(
        '/auth/session',
      );
      if (probe.authenticated && probe.session) {
        applySession(probe.session);
      } else {
        setCsrfToken(null);
        setSession(null);
        setActiveRoleState(null);
        if (!deliberateLogoutRef.current && lastUserIdRef.current) {
          saveExpiryReturn(
            lastUserIdRef.current,
            `${window.location.pathname}${window.location.search}`,
          );
        }
        setError(null);
      }
    } catch (err) {
      setCsrfToken(null);
      setSession(null);
      setActiveRoleState(null);
      if (err instanceof ApiClientError && err.status === 401) {
        if (!deliberateLogoutRef.current && lastUserIdRef.current) {
          saveExpiryReturn(
            lastUserIdRef.current,
            `${window.location.pathname}${window.location.search}`,
          );
        }
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to verify session. Please retry.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    if (didInitSessionRef.current) return;
    didInitSessionRef.current = true;
    void refreshSession();
  }, [refreshSession]);

  // Mid-session expiry handler: record return target strictly tied to current user ID
  useEffect(() => {
    const onExpired = () => {
      if (deliberateLogoutRef.current) return;
      const uid = lastUserIdRef.current;
      if (uid) {
        saveExpiryReturn(uid, `${window.location.pathname}${window.location.search}`);
      }
      setCsrfToken(null);
      setSession(null);
      setActiveRoleState(null);
    };
    window.addEventListener('fg:session-expired', onExpired);
    return () => window.removeEventListener('fg:session-expired', onExpired);
  }, []);

  // Cross-tab logout sync: signing out in Tab 1 clears Tab 2 immediately without return state
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOGOUT_BROADCAST_KEY && e.newValue) {
        clearClientAuthState(false);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [clearClientAuthState]);

  const login = useCallback(
    async (input: LoginInput): Promise<{ session: AuthSessionDTO; returnPath: string | null }> => {
      const data = await apiRequest<AuthSessionDTO>('/auth/login', {
        method: 'POST',
        body: input,
      });
      // Only return to a previous page after a session expiry AND for the exact same user ID
      const returnPath = consumeExpiryReturnForUser(data.user.id);
      applySession(data);
      setError(null);
      return { session: data, returnPath };
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    // Mark deliberate logout & wipe transient/draft state BEFORE triggering session=null re-render
    clearClientAuthState(true);
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST' });
    } catch {
      // Even if logout request fails (e.g. already expired), client state is cleanly cleared
    }
  }, [clearClientAuthState]);

  const setActiveRole = useCallback(
    (role: RoleCode) => {
      if (!session || !session.user.roles.includes(role)) return;
      setActiveRoleState(role);
      saveRole(session.user.id, role);
    },
    [session],
  );

  const updateSession = useCallback(
    (next: AuthSessionDTO) => {
      applySession(next);
    },
    [applySession],
  );

  const hasPermission = useCallback(
    (permission: PermissionCode) => Boolean(session?.permissions.includes(permission)),
    [session],
  );

  const needsWorkspaceChoice = Boolean(
    session && session.user.roles.length > 1 && activeRole === null,
  );

  const value = useMemo(
    () => ({
      session,
      activeRole,
      needsWorkspaceChoice,
      isLoading,
      error,
      hasPermission,
      setActiveRole,
      login,
      logout,
      updateSession,
      refreshSession,
    }),
    [
      session,
      activeRole,
      needsWorkspaceChoice,
      isLoading,
      error,
      hasPermission,
      setActiveRole,
      login,
      logout,
      updateSession,
      refreshSession,
    ],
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
