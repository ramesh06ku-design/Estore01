import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { getDevelopmentEmails } from '../src/integrations/email/email.provider.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

async function ownerLogin() {
  const shop = await ShopModel.create({ name: 'Team Shop', slug: 'team', status: 'active' });
  const owner = await ShopMemberModel.create({
    shopId: shop._id, emailNormalized: 'owner@team.test', passwordHash: await hashPassword('StrongPassword123!'),
    displayName: 'Owner', role: 'shop_owner', emailVerifiedAt: new Date(),
  });
  const login = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', 'team.localhost')
    .send({ email: 'owner@team.test', password: 'StrongPassword123!' });
  return { owner, accessToken: String(login.body.data.accessToken) };
}

describe('shop member management', () => {
  it('invites, accepts, lists, protects ownership, and revokes sessions after role changes', async () => {
    const { owner, accessToken } = await ownerLogin();
    const invited = await request(app).post('/api/v1/tenant/members/invitations').set('host', 'team.localhost')
      .set('authorization', `Bearer ${accessToken}`).send({ email: 'admin@team.test', role: 'shop_admin' });
    expect(invited.status).toBe(201);
    const invitationEmail = getDevelopmentEmails().find((item) => item.template === 'shop_member_invitation')!;
    const inviteToken = new URL(invitationEmail.variables.actionUrl!).searchParams.get('token');
    const accepted = await request(app).post('/api/v1/tenant/members/invitations/accept').set('host', 'team.localhost').send({
      token: inviteToken, password: 'AdminPassword123!', displayName: 'Team Admin',
    });
    expect(accepted.status).toBe(201);
    const adminId = String(accepted.body.data.memberId);

    const adminLogin = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', 'team.localhost')
      .send({ email: 'admin@team.test', password: 'AdminPassword123!' });
    const adminToken = String(adminLogin.body.data.accessToken);
    const escalation = await request(app).post('/api/v1/tenant/members/invitations').set('host', 'team.localhost')
      .set('authorization', `Bearer ${adminToken}`).send({ email: 'new-owner@team.test', role: 'shop_owner' });
    expect(escalation.status).toBe(403);
    expect(escalation.body.error.code).toBe('PRIVILEGE_ESCALATION_DENIED');
    const platformDenied = await request(app).get('/api/v1/platform/shops')
      .set('authorization', `Bearer ${adminToken}`);
    expect(platformDenied.status).toBe(403);

    const lastOwner = await request(app).delete(`/api/v1/tenant/members/${owner.id}`).set('host', 'team.localhost')
      .set('authorization', `Bearer ${accessToken}`);
    expect(lastOwner.status).toBe(409);
    expect(lastOwner.body.error.code).toBe('LAST_OWNER_PROTECTED');

    expect((await request(app).patch(`/api/v1/tenant/members/${adminId}/role`).set('host', 'team.localhost')
      .set('authorization', `Bearer ${accessToken}`).send({ role: 'shop_owner' })).status).toBe(204);
    expect((await request(app).get('/api/v1/tenant/members').set('host', 'team.localhost')
      .set('authorization', `Bearer ${adminToken}`)).status).toBe(401);

    const listed = await request(app).get('/api/v1/tenant/members?limit=10').set('host', 'team.localhost')
      .set('authorization', `Bearer ${accessToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.items).toHaveLength(2);
    expect(await AuditEventModel.countDocuments({ action: { $in: ['shop_member.invited', 'shop_member.role_changed'] } })).toBe(2);
  });
});
