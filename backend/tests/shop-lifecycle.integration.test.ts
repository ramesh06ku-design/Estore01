import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { PlatformAdminModel } from '../src/modules/auth/platform-admin.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

describe('Super Admin shop lifecycle', () => {
  it('enforces valid audited status transitions and status-aware tenant access', async () => {
    await PlatformAdminModel.create({
      emailNormalized: 'platform@estore.test', passwordHash: await hashPassword('StrongPassword123!'),
      displayName: 'Platform Admin', emailVerifiedAt: new Date(),
    });
    const login = await request(app).post('/api/v1/platform/auth/login').send({
      email: 'platform@estore.test', password: 'StrongPassword123!',
    });
    const auth = { authorization: `Bearer ${String(login.body.data.accessToken)}` };
    const shop = await ShopModel.create({ name: 'Lifecycle Shop', slug: 'lifecycle', status: 'pending' });

    expect((await request(app).post(`/api/v1/platform/shops/${shop.id}/approve`).set(auth).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/platform/shops/${shop.id}/approve`).set(auth).send({})).status).toBe(409);
    expect((await request(app).get('/api/v1/tenant/shop').set('host', 'lifecycle.localhost')).status).toBe(200);

    const suspended = await request(app).post(`/api/v1/platform/shops/${shop.id}/suspend`).set(auth)
      .send({ reason: 'Security review required' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.statusReason).toBe('Security review required');
    expect((await request(app).get('/api/v1/tenant/shop').set('host', 'lifecycle.localhost')).status).toBe(403);
    expect((await request(app).post(`/api/v1/platform/shops/${shop.id}/reactivate`).set(auth).send({
      reason: 'Security review completed',
    })).status).toBe(200);

    const rejected = await ShopModel.create({ name: 'Rejected Application', slug: 'rejected-app', status: 'pending' });
    expect((await request(app).post(`/api/v1/platform/shops/${rejected.id}/reject`).set(auth)
      .send({ reason: 'Application information is incomplete' })).status).toBe(200);
    expect(await AuditEventModel.countDocuments({ targetType: 'shop' })).toBe(4);

    const search = await request(app).get('/api/v1/platform/shops?search=Lifecycle&status=active').set(auth);
    expect(search.status).toBe(200);
    expect(search.body.data.items[0].slug).toBe('lifecycle');
  });
});
