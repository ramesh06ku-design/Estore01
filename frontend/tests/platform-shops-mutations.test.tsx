import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCreateShop } from '@/features/platform/shops/hooks';

const mocks = vi.hoisted(() => ({ authorizedRequest: vi.fn() }));
vi.mock('@/services/auth/auth-provider', () => ({ useAuth: () => ({ authorizedRequest: mocks.authorizedRequest }) }));

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) { return <QueryClientProvider client={client}>{children}</QueryClientProvider>; };
}

describe('platform shop mutations', () => {
  beforeEach(() => mocks.authorizedRequest.mockReset());

  it('invalidates directory and dashboard queries after successful provisioning', async () => {
    mocks.authorizedRequest.mockResolvedValue({ shop: { id: 'shop-id', name: 'Fixture', slug: 'fixture', status: 'pending' }, owner: { id: 'owner-id', email: 'owner@example.test', displayName: 'Owner', role: 'shop_owner' } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const invalidation = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useCreateShop(), { wrapper: wrapper(client) });
    await act(async () => { await result.current.mutateAsync({ name: 'Fixture', slug: 'fixture', status: 'pending', owner: { displayName: 'Owner', email: 'owner@example.test', password: 'correct-horse-battery' } }); });
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ['platform', 'shops'] });
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ['platform', 'dashboard'] });
  });
});
