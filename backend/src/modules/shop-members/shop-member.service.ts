import mongoose, { Types } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/security/opaque-token.js';
import { env } from '../../config/env.js';
import { emailProvider } from '../../integrations/email/email.provider.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { hashPassword } from '../auth/password.js';
import { revokeAllIdentitySessions } from '../auth/session.service.js';
import { ShopMemberModel } from '../auth/shop-member.model.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { ShopInvitationModel } from './shop-invitation.model.js';

function requireOwner(actor: AuthPrincipal): void {
  if (actor.role !== 'shop_owner') throw new AppError(403, 'Only a shop owner may perform this action', 'OWNER_REQUIRED');
}

export const shopMemberService = {
  async invite(shopId: string, actor: AuthPrincipal, input: { email: string; role: 'shop_owner' | 'shop_admin' }, audit: AuditContext) {
    if (actor.role === 'customer' || actor.role === 'super_admin' || actor.shopId !== shopId) {
      throw new AppError(403, 'Insufficient permissions', 'FORBIDDEN');
    }
    if (input.role === 'shop_owner' && actor.role !== 'shop_owner') {
      throw new AppError(403, 'Only an owner may invite another owner', 'PRIVILEGE_ESCALATION_DENIED');
    }
    if (await ShopMemberModel.exists({ shopId, emailNormalized: input.email, status: 'active' })) {
      throw new AppError(409, 'An active member already uses this email', 'MEMBER_ALREADY_EXISTS');
    }
    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + env.MEMBER_INVITATION_TTL_HOURS * 3_600_000);
    const invitation = await ShopInvitationModel.findOneAndUpdate(
      { shopId, emailNormalized: input.email, status: 'pending' },
      {
        $set: {
          role: input.role, invitedBy: actor.subject, tokenHash: hashOpaqueToken(rawToken), expiresAt,
        },
        $setOnInsert: { shopId, emailNormalized: input.email, status: 'pending' },
      },
      { new: true, upsert: true },
    ).exec();
    await emailProvider.send({
      to: input.email,
      template: 'shop_member_invitation',
      variables: { actionUrl: `${env.PUBLIC_APP_URL}/accept-invitation?token=${encodeURIComponent(rawToken)}` },
    });
    await recordAuditEvent({
      ...audit, actor, shopId, action: 'shop_member.invited', targetType: 'shop_invitation', targetId: invitation.id,
      metadata: { role: input.role },
    });
    return { id: invitation.id, email: invitation.emailNormalized, role: invitation.role, status: invitation.status, expiresAt };
  },

  async accept(shopId: string, input: { token: string; password: string; displayName: string }, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let memberId = '';
      await session.withTransaction(async () => {
        const invitation = await ShopInvitationModel.findOne({
          shopId, tokenHash: hashOpaqueToken(input.token), status: 'pending', expiresAt: { $gt: new Date() },
        }).select('+tokenHash').session(session).exec();
        if (!invitation) throw new AppError(400, 'Invitation is invalid, expired, or already used', 'INVITATION_INVALID');
        const member = await ShopMemberModel.create([{
          shopId,
          emailNormalized: invitation.emailNormalized,
          passwordHash: await hashPassword(input.password),
          displayName: input.displayName,
          role: invitation.role,
          emailVerifiedAt: new Date(),
        }], { session });
        memberId = member[0]!.id;
        invitation.status = 'accepted';
        invitation.acceptedAt = new Date();
        invitation.acceptedMemberId = member[0]!._id;
        await invitation.save({ session });
        await recordAuditEvent({
          ...audit, shopId, action: 'shop_member.invitation_accepted', targetType: 'shop_member', targetId: memberId,
          metadata: { role: invitation.role },
        }, session);
      });
      return { memberId };
    } finally {
      await session.endSession();
    }
  },

  async list(shopId: string, input: { limit: number; cursor?: string | undefined; status?: 'active' | 'disabled' | undefined }) {
    const filter = {
      shopId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.cursor ? { _id: { $lt: new Types.ObjectId(input.cursor) } } : {}),
    };
    const items = await ShopMemberModel.find(filter)
      .select('emailNormalized displayName role status emailVerifiedAt createdAt')
      .sort({ _id: -1 }).limit(input.limit).lean().exec();
    return { items, nextCursor: items.length === input.limit ? items.at(-1)?._id.toString() : null };
  },

  async changeRole(shopId: string, actor: AuthPrincipal, memberId: string, role: 'shop_owner' | 'shop_admin', audit: AuditContext) {
    requireOwner(actor);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const member = await ShopMemberModel.findOne({ _id: memberId, shopId, status: 'active' }).session(session).exec();
        if (!member) throw new AppError(404, 'Member not found', 'MEMBER_NOT_FOUND');
        if (member.role === 'shop_owner' && role !== 'shop_owner') {
          const otherOwner = await ShopMemberModel.exists({
            shopId, _id: { $ne: member._id }, role: 'shop_owner', status: 'active',
          }).session(session);
          if (!otherOwner) throw new AppError(409, 'The last active shop owner cannot be demoted', 'LAST_OWNER_PROTECTED');
        }
        const previousRole = member.role;
        member.role = role;
        await member.save({ session });
        await recordAuditEvent({
          ...audit, actor, shopId, action: 'shop_member.role_changed', targetType: 'shop_member', targetId: member.id,
          metadata: { previousRole, newRole: role },
        }, session);
        await revokeAllIdentitySessions({ domain: 'shop_member', subjectId: memberId, shopId, reason: 'role_changed' }, session);
      });
    } finally {
      await session.endSession();
    }
  },

  async deactivate(shopId: string, actor: AuthPrincipal, memberId: string, audit: AuditContext) {
    requireOwner(actor);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const member = await ShopMemberModel.findOne({ _id: memberId, shopId, status: 'active' }).session(session).exec();
        if (!member) throw new AppError(404, 'Member not found', 'MEMBER_NOT_FOUND');
        if (member.role === 'shop_owner') {
          const otherOwner = await ShopMemberModel.exists({
            shopId, _id: { $ne: member._id }, role: 'shop_owner', status: 'active',
          }).session(session);
          if (!otherOwner) throw new AppError(409, 'The last active shop owner cannot be removed', 'LAST_OWNER_PROTECTED');
        }
        member.status = 'disabled';
        await member.save({ session });
        await recordAuditEvent({
          ...audit, actor, shopId, action: 'shop_member.deactivated', targetType: 'shop_member', targetId: member.id,
          metadata: { role: member.role },
        }, session);
        await revokeAllIdentitySessions({
          domain: 'shop_member', subjectId: memberId, shopId, reason: 'membership_deactivated',
        }, session);
      });
    } finally {
      await session.endSession();
    }
  },
};
