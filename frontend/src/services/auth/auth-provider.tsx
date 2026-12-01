import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { currentTenant } from '@/app/config/tenant';
import { ApiError, apiRequest } from '@/services/api/client';
import type { RequestOptions } from '@/services/api/types';
import { readPersistedSession, removePersistedSession, writePersistedSession } from './storage';
import type { AuthDomain, AuthPrincipal, AuthSession, CustomerRegistrationInput, LoginInput } from './types';

const tokenSchema = z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(32) });
const accountSchema = z.object({
  id: z.string(), email: z.string().email(), displayName: z.string(), emailVerified: z.boolean(),
});
const platformLoginSchema = tokenSchema.extend({ admin: accountSchema });
const shopLoginSchema = tokenSchema.extend({ member: accountSchema.extend({ role: z.enum(['shop_owner', 'shop_admin']) }) });
const customerLoginSchema = tokenSchema.extend({ customer: accountSchema });

type SessionMap = Record<AuthDomain, AuthSession | null>;

interface AuthContextValue {
  sessions: SessionMap;
  restoring: boolean;
  login: (domain: AuthDomain, input: LoginInput) => Promise<AuthSession>;
  registerCustomer: (input: CustomerRegistrationInput) => Promise<AuthSession>;
  logout: (domain: AuthDomain) => Promise<void>;
  authorizedRequest: <T>(domain: AuthDomain, path: string, options?: RequestOptions) => Promise<T>;
}

const emptySessions: SessionMap = { platform: null, shop_member: null, customer: null };
const AuthContext = createContext<AuthContextValue | null>(null);

function refreshEndpoint(domain: AuthDomain): string {
  if (domain === 'platform') return '/platform/auth/refresh';
  return domain === 'shop_member' ? '/tenant/auth/shop-admin/refresh' : '/tenant/auth/customers/refresh';
}

function loginEndpoint(domain: AuthDomain): string {
  if (domain === 'platform') return '/platform/auth/login';
  return domain === 'shop_member' ? '/tenant/auth/shop-admin/login' : '/tenant/auth/customers/login';
}

function principalFromLogin(domain: AuthDomain, payload: unknown): AuthSession {
  if (domain === 'platform') {
    const parsed = platformLoginSchema.parse(payload);
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken, principal: { ...parsed.admin, role: 'super_admin' } };
  }
  if (domain === 'shop_member') {
    const parsed = shopLoginSchema.parse(payload);
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken, principal: parsed.member };
  }
  const parsed = customerLoginSchema.parse(payload);
  return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken, principal: { ...parsed.customer, role: 'customer' } };
}

function domainsForHost(): AuthDomain[] {
  return currentTenant().isPlatformHost ? ['platform'] : ['shop_member', 'customer'];
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [sessions, setSessions] = useState<SessionMap>(emptySessions);
  const [restoring, setRestoring] = useState(true);
  const sessionsRef = useRef(sessions);
  const refreshes = useRef<Partial<Record<AuthDomain, Promise<AuthSession>>>>({});

  useEffect(() => { sessionsRef.current = sessions; }, [sessions]);

  const commit = useCallback((domain: AuthDomain, session: AuthSession | null) => {
    setSessions((current) => ({ ...current, [domain]: session }));
    if (session) writePersistedSession(domain, { refreshToken: session.refreshToken, principal: session.principal });
    else removePersistedSession(domain);
  }, []);

  const refreshDomain = useCallback(async (domain: AuthDomain, fallback?: AuthPrincipal): Promise<AuthSession> => {
    const active = refreshes.current[domain];
    if (active) return active;
    const current = sessionsRef.current[domain];
    const persisted = readPersistedSession(domain);
    const refreshToken = current?.refreshToken ?? persisted?.refreshToken;
    const principal = current?.principal ?? persisted?.principal ?? fallback;
    if (!refreshToken || !principal) throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication required');

    const promise = apiRequest<unknown>(refreshEndpoint(domain), {
      method: 'POST', body: { refreshToken },
    }).then((payload) => {
      const tokens = tokenSchema.parse(payload);
      const session = { ...tokens, principal };
      commit(domain, session);
      return session;
    }).catch((error: unknown) => {
      commit(domain, null);
      throw error;
    }).finally(() => { delete refreshes.current[domain]; });

    refreshes.current[domain] = promise;
    return promise;
  }, [commit]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(domainsForHost().map(async (domain) => {
      const persisted = readPersistedSession(domain);
      if (!persisted) return;
      try {
        const session = await refreshDomain(domain, persisted.principal);
        if (cancelled) commit(domain, null);
        else commit(domain, session);
      } catch {
        commit(domain, null);
      }
    })).finally(() => { if (!cancelled) setRestoring(false); });
    return () => { cancelled = true; };
  }, [commit, refreshDomain]);

  const login = useCallback(async (domain: AuthDomain, input: LoginInput) => {
    const payload = await apiRequest<unknown>(loginEndpoint(domain), { method: 'POST', body: input });
    const session = principalFromLogin(domain, payload);
    queryClient.clear();
    commit(domain, session);
    return session;
  }, [commit, queryClient]);

  const registerCustomer = useCallback(async (input: CustomerRegistrationInput) => {
    const payload = await apiRequest<unknown>('/tenant/auth/customers/register', { method: 'POST', body: input });
    const session = principalFromLogin('customer', payload);
    queryClient.clear();
    commit('customer', session);
    return session;
  }, [commit, queryClient]);

  const logout = useCallback(async (domain: AuthDomain) => {
    const session = sessionsRef.current[domain];
    try {
      if (session) {
        const path = domain === 'platform' ? '/platform/auth/logout' : '/tenant/auth/logout';
        await apiRequest<void>(path, { method: 'POST', token: session.accessToken });
      }
    } finally {
      commit(domain, null);
      queryClient.clear();
    }
  }, [commit, queryClient]);

  const authorizedRequest = useCallback(async <T,>(domain: AuthDomain, path: string, options: RequestOptions = {}) => {
    let session = sessionsRef.current[domain];
    if (!session) throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication required');
    try {
      return await apiRequest<T>(path, { ...options, token: session.accessToken });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      session = await refreshDomain(domain);
      return apiRequest<T>(path, { ...options, token: session.accessToken });
    }
  }, [refreshDomain]);

  const value = useMemo<AuthContextValue>(() => ({
    sessions, restoring, login, registerCustomer, logout, authorizedRequest,
  }), [authorizedRequest, login, logout, registerCustomer, restoring, sessions]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Hook and provider intentionally share their private context.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
