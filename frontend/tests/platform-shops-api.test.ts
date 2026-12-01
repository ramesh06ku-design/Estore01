import { describe, expect, it, vi } from 'vitest';
import { createShop, getShopAudit, getShopDetail, getShops, setShopMemberStatus, setShopStatus } from '@/features/platform/shops/api';

describe('platform shop API contracts', () => {
  it('serializes only supported server-side directory filters and cursor pagination', async () => {
    const request = vi.fn().mockResolvedValue({ items: [], nextCursor: null });
    await getShops(request, { limit: 20, search: 'demo', status: 'active', planCode: 'free', from: '2026-11-01', to: '2026-11-30' }, '507f1f77bcf86cd799439011');
    expect(request).toHaveBeenCalledWith('platform', '/platform/shops?limit=20&search=demo&status=active&planCode=free&from=2026-11-01&to=2026-11-30&cursor=507f1f77bcf86cd799439011');
  });

  it('uses actual detail and bounded audit endpoints', async () => {
    const request = vi.fn().mockResolvedValue({});
    await getShopDetail(request, 'shop-id');
    await getShopAudit(request, 'shop-id');
    expect(request).toHaveBeenNthCalledWith(1, 'platform', '/platform/shops/shop-id');
    expect(request).toHaveBeenNthCalledWith(2, 'platform', '/platform/shops/shop-id/audit?limit=20');
  });

  it('submits supported provisioning and audited lifecycle payloads only', async () => {
    const request = vi.fn().mockResolvedValue({});
    const input = { name: 'Demo', slug: 'demo', status: 'pending' as const, owner: { displayName: 'Owner', email: 'owner@example.test', password: 'safe-password-123' } };
    await createShop(request, input);
    await setShopStatus(request, 'shop-id', 'suspended', 'Risk review');
    await setShopMemberStatus(request, 'shop-id', 'member-id', 'disabled', 'Access review');
    expect(request).toHaveBeenNthCalledWith(1, 'platform', '/platform/shops', { method: 'POST', body: input });
    expect(request).toHaveBeenNthCalledWith(2, 'platform', '/platform/shops/shop-id/status', { method: 'PATCH', body: { status: 'suspended', reason: 'Risk review' } });
    expect(request).toHaveBeenNthCalledWith(3, 'platform', '/platform/shops/shop-id/admins/member-id/status', { method: 'PATCH', body: { status: 'disabled', reason: 'Access review' } });
  });
});
