import { describe, expect, it } from 'vitest';
import { normalizeTrendPoints } from '@/features/platform/dashboard/trend-data';
import { shopLifecycleActions } from '@/features/platform/shops/lifecycle';
import { createShopFormSchema } from '@/features/platform/shops/validation';
import { createShopFieldError } from '@/features/platform/shops/errors';
import { ApiError } from '@/services/api/client';

describe('platform shop validation and lifecycle', () => {
  const valid = { name: 'Fixture Shop', slug: 'fixture-shop', status: 'pending', owner: { displayName: 'Fixture Owner', email: 'owner@example.test', password: 'correct-horse-battery' } };

  it('accepts a supported provisioning form and normalizes slug and email', () => {
    expect(createShopFormSchema.parse({ ...valid, slug: 'Fixture-Shop', owner: { ...valid.owner, email: 'OWNER@EXAMPLE.TEST' } })).toMatchObject({ slug: 'fixture-shop', owner: { email: 'owner@example.test' } });
  });

  it('rejects reserved, malformed and short-password provisioning input', () => {
    expect(createShopFormSchema.safeParse({ ...valid, slug: 'admin' }).success).toBe(false);
    expect(createShopFormSchema.safeParse({ ...valid, slug: 'nested.shop' }).success).toBe(false);
    expect(createShopFormSchema.safeParse({ ...valid, owner: { ...valid.owner, password: 'short' } }).success).toBe(false);
  });

  it('maps duplicate provisioning conflicts without exposing submitted credentials', () => {
    expect(createShopFieldError(new ApiError(409, 'DUPLICATE_KEY', 'Duplicate value'))).toEqual({ field: 'slug', message: 'This subdomain is already registered' });
    expect(createShopFieldError(new ApiError(409, 'OWNER_EMAIL_CONFLICT', 'Duplicate owner'))).toEqual({ field: 'owner.email', message: 'This owner email is already in use for the new shop' });
  });

  it('exposes only eligible reversible lifecycle actions', () => {
    expect(shopLifecycleActions('pending').map((item) => item.label)).toEqual(['Approve shop']);
    expect(shopLifecycleActions('active')[0]).toMatchObject({ target: 'suspended', reasonRequired: true });
    expect(shopLifecycleActions('suspended').map((item) => item.label)).toEqual(['Reactivate shop']);
    expect(shopLifecycleActions('rejected')).toEqual([]);
    expect(shopLifecycleActions('deleting')).toEqual([]);
  });

  it('fills contract-guaranteed omitted daily buckets with zero and preserves sparse counts', () => {
    const result = normalizeTrendPoints([{ periodStart: '2026-11-02T00:00:00.000Z', count: 2 }], '2026-11-01', '2026-11-03');
    expect(result).toEqual([{ date: '2026-11-01', count: 0 }, { date: '2026-11-02', count: 2 }, { date: '2026-11-03', count: 0 }]);
  });
});
