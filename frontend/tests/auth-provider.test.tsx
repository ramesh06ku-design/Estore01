import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/services/auth/auth-provider';

const oldAccessToken = 'old-access-token';
const newAccessToken = 'new-access-token';
const firstRefreshToken = 'refresh-token-00000000000000000001';
const rotatedRefreshToken = 'refresh-token-00000000000000000002';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

function platformLoginEnvelope() {
  return {
    success: true,
    data: {
      admin: {
        id: 'admin-1',
        email: 'admin@example.test',
        displayName: 'Demo Admin',
        emailVerified: true,
      },
      accessToken: oldAccessToken,
      refreshToken: firstRefreshToken,
    },
  };
}

function createHarness() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;
  }
  return { queryClient, Wrapper };
}

afterEach(() => vi.unstubAllGlobals());

describe('AuthProvider', () => {
  it('coalesces concurrent refreshes and retries both authorized requests with the rotated access token', async () => {
    let refreshCalls = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestUrl(input);
      if (url.endsWith('/platform/auth/login')) return Promise.resolve(json(platformLoginEnvelope()));
      if (url.endsWith('/platform/auth/refresh')) {
        refreshCalls += 1;
        return Promise.resolve(json({ success: true, data: { accessToken: newAccessToken, refreshToken: rotatedRefreshToken } }));
      }
      if (url.includes('/protected/')) {
        const token = new Headers(init?.headers).get('Authorization');
        if (token === `Bearer ${oldAccessToken}`) {
          return Promise.resolve(json({ success: false, error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' } }, 401));
        }
        return Promise.resolve(json({ success: true, data: { authorizedWith: token } }));
      }
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { Wrapper } = createHarness();
    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.restoring).toBe(false));

    await act(async () => {
      await result.current.login('platform', { email: 'admin@example.test', password: 'safe-test-password' });
    });

    let responses: Array<{ authorizedWith: string | null }> = [];
    await act(async () => {
      responses = await Promise.all([
        result.current.authorizedRequest<{ authorizedWith: string | null }>('platform', '/protected/one'),
        result.current.authorizedRequest<{ authorizedWith: string | null }>('platform', '/protected/two'),
      ]);
    });

    expect(refreshCalls).toBe(1);
    expect(responses).toEqual([
      { authorizedWith: `Bearer ${newAccessToken}` },
      { authorizedWith: `Bearer ${newAccessToken}` },
    ]);
    expect(result.current.sessions.platform?.refreshToken).toBe(rotatedRefreshToken);
  });

  it('clears cached data on login and logout while removing only the active session', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL): Promise<Response> => {
      const url = requestUrl(input);
      if (url.endsWith('/platform/auth/login')) return Promise.resolve(json(platformLoginEnvelope()));
      if (url.endsWith('/platform/auth/logout')) return Promise.resolve(json({ success: true, data: null }));
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { queryClient, Wrapper } = createHarness();
    queryClient.setQueryData(['tenant', 'private'], { secret: 'cached' });
    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.restoring).toBe(false));

    await act(async () => {
      await result.current.login('platform', { email: 'admin@example.test', password: 'safe-test-password' });
    });
    expect(queryClient.getQueryData(['tenant', 'private'])).toBeUndefined();

    queryClient.setQueryData(['platform', 'private'], { secret: 'cached-again' });
    await act(async () => {
      await result.current.logout('platform');
    });

    expect(result.current.sessions.platform).toBeNull();
    expect(queryClient.getQueryData(['platform', 'private'])).toBeUndefined();
    expect(window.sessionStorage.length).toBe(0);
  });
});
