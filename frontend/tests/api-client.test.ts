import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '@/services/api/client';

afterEach(() => vi.unstubAllGlobals());

describe('API client', () => {
  it('parses successful API envelopes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { status: 'ok' } }), { status: 200, headers: { 'content-type': 'application/json' } })));
    await expect(apiRequest<{ status: string }>('/health')).resolves.toEqual({ status: 'ok' });
  });

  it('preserves structured validation errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: { fieldErrors: { email: ['Invalid email'] } } }, requestId: 'request-1' }), { status: 400, headers: { 'content-type': 'application/json' } })));
    const error = await apiRequest('/tenant/auth/customers/login').catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldMessages()).toEqual({ email: 'Invalid email' });
  });

  it('maps network failures without leaking request data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(apiRequest('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('adds bearer authorization and serializes JSON request bodies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { accepted: true } }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/tenant/shop/admin', { method: 'POST', token: 'test-access-token', body: { enabled: true } });

    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(request.headers).get('Authorization')).toBe('Bearer test-access-token');
    expect(new Headers(request.headers).get('Content-Type')).toBe('application/json');
    expect(request.body).toBe(JSON.stringify({ enabled: true }));
  });
});
