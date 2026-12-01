import { describe, expect, it } from 'vitest';
import { resolveFrontendTenant } from '@/app/config/tenant';

describe('frontend tenant resolution', () => {
  it('recognizes the platform host', () => {
    expect(resolveFrontendTenant('localhost')).toMatchObject({ isPlatformHost: true, slug: null });
  });

  it('resolves exactly one tenant subdomain', () => {
    expect(resolveFrontendTenant('demo-store.localhost')).toMatchObject({ isPlatformHost: false, slug: 'demo-store' });
  });

  it('does not accept nested tenant subdomains', () => {
    expect(resolveFrontendTenant('nested.demo-store.localhost').slug).toBeNull();
  });
});
