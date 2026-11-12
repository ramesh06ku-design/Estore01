import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { PlatformAdminModel } from '../src/modules/auth/platform-admin.model.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

async function createShop(slug: string) {
  return ShopModel.create({ name: `${slug} shop`, slug, status: 'active' });
}

const registration = {
  email: 'customer@example.com',
  password: 'StrongPassword123!',
  displayName: 'Customer One',
};

describe('tenant-scoped customer authentication', () => {
  it('allows the same customer email in different shops but not twice in one shop', async () => {
    await Promise.all([createShop('alpha'), createShop('beta')]);
    const alpha = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'alpha.localhost').send(registration);
    const beta = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'beta.localhost').send(registration);
    const duplicate = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'alpha.localhost').send(registration);

    expect(alpha.status).toBe(201);
    expect(beta.status).toBe(201);
    expect(duplicate.status).toBe(409);
    expect(await CustomerModel.countDocuments()).toBe(2);
  });

  it('validates registration and authenticates only against the current shop', async () => {
    await Promise.all([createShop('alpha'), createShop('beta')]);
    const invalid = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'alpha.localhost').send({
      email: 'not-an-email', password: 'short', displayName: '',
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'alpha.localhost').send(registration);
    const credentials = { email: registration.email, password: registration.password };
    const login = await request(app).post('/api/v1/tenant/auth/customers/login').set('host', 'alpha.localhost').send(credentials);
    const otherShop = await request(app).post('/api/v1/tenant/auth/customers/login').set('host', 'beta.localhost').send(credentials);
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeTypeOf('string');
    expect(otherShop.status).toBe(401);
  });

  it('blocks a valid shop-admin token from another tenant', async () => {
    const [alpha] = await Promise.all([createShop('alpha'), createShop('beta')]);
    await ShopMemberModel.create({
      shopId: alpha._id,
      emailNormalized: 'owner@example.com',
      passwordHash: await hashPassword('StrongPassword123!'),
      displayName: 'Alpha Owner',
      role: 'shop_owner',
    });
    const login = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', 'alpha.localhost').send({
      email: 'owner@example.com', password: 'StrongPassword123!',
    });
    const crossTenant = await request(app)
      .get('/api/v1/tenant/shop/admin')
      .set('host', 'beta.localhost')
      .set('authorization', `Bearer ${String(login.body.data.accessToken)}`);
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.error.code).toBe('CROSS_TENANT_ACCESS_DENIED');
  });
});

describe('platform authentication and shop provisioning', () => {
  it('lets a provisioned Super Admin create a shop and exposes no public registration', async () => {
    await PlatformAdminModel.create({
      emailNormalized: 'platform@example.com',
      passwordHash: await hashPassword('StrongPassword123!'),
      displayName: 'Platform Admin',
    });
    const login = await request(app).post('/api/v1/platform/auth/login').send({
      email: 'platform@example.com', password: 'StrongPassword123!',
    });
    expect(login.status).toBe(200);

    const created = await request(app)
      .post('/api/v1/platform/shops')
      .set('authorization', `Bearer ${String(login.body.data.accessToken)}`)
      .send({
        name: 'Created Shop',
        slug: 'created-shop',
        status: 'active',
        owner: {
          email: 'owner@example.com',
          password: 'StrongPassword123!',
          displayName: 'Shop Owner',
        },
      });
    expect(created.status).toBe(201);
    expect(created.body.data.shop.slug).toBe('created-shop');

    const ownerLogin = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', 'created-shop.localhost').send({
      email: 'owner@example.com', password: 'StrongPassword123!',
    });
    expect(ownerLogin.status).toBe(200);
    expect(ownerLogin.body.data.member.role).toBe('shop_owner');

    const publicRegistration = await request(app).post('/api/v1/platform/auth/register').send(registration);
    expect(publicRegistration.status).toBe(404);
  });
});
