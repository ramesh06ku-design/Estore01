import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';
import { parseShopSlug } from '../src/modules/tenants/tenant.service.js';

describe('parseShopSlug', () => {
  it('accepts a single shop subdomain', () => {
    expect(parseShopSlug('fashion.example.com', 'example.com')).toBe('fashion');
    expect(parseShopSlug('fashion.localhost:4000', 'localhost')).toBe('fashion');
  });

  it('rejects platform, nested, root, and unrelated domains', () => {
    expect(parseShopSlug('superadmin.example.com', 'example.com')).toBeNull();
    expect(parseShopSlug('foo.bar.example.com', 'example.com')).toBeNull();
    expect(parseShopSlug('example.com', 'example.com')).toBeNull();
    expect(parseShopSlug('evil-example.com', 'example.com')).toBeNull();
  });
});

describe('tenant resolution', () => {
  it('resolves an active shop from the server host', async () => {
    await ShopModel.create({ name: 'Alpha Shop', slug: 'alpha', status: 'active' });
    const response = await request(app).get('/api/v1/tenant/shop').set('host', 'alpha.localhost');
    expect(response.status).toBe(200);
    expect(response.body.data.shop.slug).toBe('alpha');
  });

  it('rejects unknown and suspended shops', async () => {
    await ShopModel.create({ name: 'Suspended Shop', slug: 'paused', status: 'suspended' });
    const unknown = await request(app).get('/api/v1/tenant/shop').set('host', 'unknown.localhost');
    const suspended = await request(app).get('/api/v1/tenant/shop').set('host', 'paused.localhost');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('TENANT_NOT_FOUND');
    expect(suspended.status).toBe(403);
    expect(suspended.body.error.code).toBe('TENANT_SUSPENDED');
  });

  it('returns gone for shops being deleted', async () => {
    await ShopModel.create({ name: 'Closing Shop', slug: 'closing', status: 'deleting' });
    const response = await request(app).get('/api/v1/tenant/shop').set('host', 'closing.localhost');
    expect(response.status).toBe(410);
    expect(response.body.error.code).toBe('TENANT_GONE');
  });
});
