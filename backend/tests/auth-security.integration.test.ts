import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { getDevelopmentEmails } from '../src/integrations/email/email.provider.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { AuthActionTokenModel } from '../src/modules/auth/auth-action-token.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const registration = { email: 'security@example.com', password: 'StrongPassword123!', displayName: 'Secure Customer' };

async function setupShop() {
  await ShopModel.create({ name: 'Security Shop', slug: 'security', status: 'active' });
}

function tokenFromEmail(template: string): string {
  const email = [...getDevelopmentEmails()].reverse().find((item) => item.template === template);
  if (!email) throw new Error(`Missing ${template} email`);
  return new URL(email.variables.actionUrl!).searchParams.get('token')!;
}

describe('refresh sessions and account security', () => {
  it('rotates refresh tokens and revokes the family when a consumed token is reused', async () => {
    await setupShop();
    const registered = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'security.localhost').send(registration);
    const first = String(registered.body.data.refreshToken);
    const rotated = await request(app).post('/api/v1/tenant/auth/customers/refresh').set('host', 'security.localhost').send({ refreshToken: first });
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.refreshToken).not.toBe(first);

    const reuse = await request(app).post('/api/v1/tenant/auth/customers/refresh').set('host', 'security.localhost').send({ refreshToken: first });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const familyRevoked = await request(app).post('/api/v1/tenant/auth/customers/refresh').set('host', 'security.localhost')
      .send({ refreshToken: rotated.body.data.refreshToken });
    expect(familyRevoked.status).toBe(401);
    expect(await AuditEventModel.exists({ action: 'auth.refresh_token_reuse' })).toBeTruthy();
  });

  it('revokes the current access session on logout', async () => {
    await setupShop();
    const registered = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'security.localhost').send(registration);
    const accessToken = String(registered.body.data.accessToken);
    expect((await request(app).post('/api/v1/tenant/auth/logout').set('host', 'security.localhost')
      .set('authorization', `Bearer ${accessToken}`)).status).toBe(204);
    const reusedAccess = await request(app).post('/api/v1/tenant/auth/logout-all').set('host', 'security.localhost')
      .set('authorization', `Bearer ${accessToken}`);
    expect(reusedAccess.status).toBe(401);
    expect(reusedAccess.body.error.code).toBe('SESSION_REVOKED');
  });

  it('requires the current password and revokes every session after a password change', async () => {
    await setupShop();
    const registered = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'security.localhost').send(registration);
    const accessToken = String(registered.body.data.accessToken);
    const changed = await request(app).post('/api/v1/tenant/auth/password/change').set('host', 'security.localhost')
      .set('authorization', `Bearer ${accessToken}`).send({
        currentPassword: registration.password, newPassword: 'ChangedSecurePassword123!',
      });
    expect(changed.status).toBe(204);
    expect((await request(app).post('/api/v1/tenant/auth/logout-all').set('host', 'security.localhost')
      .set('authorization', `Bearer ${accessToken}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/tenant/auth/customers/login').set('host', 'security.localhost').send({
      email: registration.email, password: 'ChangedSecurePassword123!',
    })).status).toBe(200);
  });

  it('resets a password once, revokes sessions, and rejects expired or reused reset tokens', async () => {
    await setupShop();
    const registered = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'security.localhost').send(registration);
    const oldAccess = String(registered.body.data.accessToken);
    await request(app).post('/api/v1/tenant/auth/customers/forgot-password').set('host', 'security.localhost').send({ email: registration.email });
    const resetToken = tokenFromEmail('password_reset');
    const reset = await request(app).post('/api/v1/tenant/auth/customers/reset-password').set('host', 'security.localhost').send({
      token: resetToken, newPassword: 'ChangedPassword123!',
    });
    expect(reset.status).toBe(204);
    expect((await request(app).post('/api/v1/tenant/auth/customers/reset-password').set('host', 'security.localhost').send({
      token: resetToken, newPassword: 'AnotherPassword123!',
    })).status).toBe(400);
    expect((await request(app).post('/api/v1/tenant/auth/logout-all').set('host', 'security.localhost')
      .set('authorization', `Bearer ${oldAccess}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/tenant/auth/customers/login').set('host', 'security.localhost').send({
      email: registration.email, password: 'ChangedPassword123!',
    })).status).toBe(200);

    await request(app).post('/api/v1/tenant/auth/customers/forgot-password').set('host', 'security.localhost').send({ email: registration.email });
    const expiredToken = tokenFromEmail('password_reset');
    await AuthActionTokenModel.updateMany({ purpose: 'password_reset', consumedAt: { $exists: false } }, { $set: { expiresAt: new Date(0) } });
    expect((await request(app).post('/api/v1/tenant/auth/customers/reset-password').set('host', 'security.localhost').send({
      token: expiredToken, newPassword: 'ExpiredPassword123!',
    })).status).toBe(400);
  });

  it('verifies email once and keeps recovery responses account-neutral', async () => {
    await setupShop();
    await request(app).post('/api/v1/tenant/auth/customers/register').set('host', 'security.localhost').send(registration);
    const verificationToken = tokenFromEmail('email_verification');
    expect((await request(app).post('/api/v1/tenant/auth/customers/verify-email').set('host', 'security.localhost')
      .send({ token: verificationToken })).status).toBe(204);
    expect((await request(app).post('/api/v1/tenant/auth/customers/verify-email').set('host', 'security.localhost')
      .send({ token: verificationToken })).status).toBe(400);
    expect((await CustomerModel.findOne({ emailNormalized: registration.email }).lean()).emailVerifiedAt).toBeInstanceOf(Date);

    const existing = await request(app).post('/api/v1/tenant/auth/customers/forgot-password').set('host', 'security.localhost').send({ email: registration.email });
    const missing = await request(app).post('/api/v1/tenant/auth/customers/forgot-password').set('host', 'security.localhost').send({ email: 'missing@example.com' });
    expect(existing.status).toBe(202);
    expect(missing.status).toBe(202);
    expect(existing.body).toEqual(missing.body);
  });
});
