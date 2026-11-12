import mongoose, { Types } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { authRepository } from '../auth/auth.repository.js';
import { hashPassword } from '../auth/password.js';
import { shopRepository } from './shop.repository.js';
import { ShopModel, type Shop } from './shop.model.js';

type LifecycleAction = 'approve' | 'reject' | 'suspend' | 'reactivate';
const transitions: Record<LifecycleAction, { from: Shop['status']; to: Shop['status'] }> = {
  approve: { from: 'pending', to: 'active' },
  reject: { from: 'pending', to: 'rejected' },
  suspend: { from: 'active', to: 'suspended' },
  reactivate: { from: 'suspended', to: 'active' },
};

export const shopService = {
  async create(input: {
    name: string;
    slug: string;
    status: 'pending' | 'active';
    owner: { email: string; password: string; displayName: string };
  }) {
    const passwordHash = await hashPassword(input.owner.password);
    const shop = await shopRepository.create({ name: input.name, slug: input.slug, status: input.status });
    try {
      const owner = await authRepository.createShopOwner(shop.id, {
        emailNormalized: input.owner.email,
        passwordHash,
        displayName: input.owner.displayName,
      });
      return {
        shop: { id: shop.id, name: shop.name, slug: shop.slug, status: shop.status },
        owner: { id: owner.id, email: owner.emailNormalized, displayName: owner.displayName, role: owner.role },
      };
    } catch (error) {
      await shopRepository.deleteProvisioningFailure(shop.id);
      throw error;
    }
  },

  async getByIdentifier(identifier: string) {
    const shop = Types.ObjectId.isValid(identifier)
      ? await shopRepository.findById(identifier)
      : await shopRepository.findBySlug(identifier.toLowerCase());
    if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND');
    return shop;
  },

  async list(input: { limit: number; cursor?: string | undefined; status?: Shop['status'] | undefined; search?: string | undefined }) {
    const shops = await shopRepository.list(input);
    return {
      items: shops,
      nextCursor: shops.length === input.limit ? shops.at(-1)?._id.toString() : null,
    };
  },

  async transition(
    shopId: string,
    action: LifecycleAction,
    reason: string | undefined,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    if (actor.role !== 'super_admin') throw new AppError(403, 'Super Admin access required', 'FORBIDDEN');
    const transition = transitions[action];
    const session = await mongoose.startSession();
    try {
      let result: Awaited<ReturnType<typeof ShopModel.findById>> = null;
      await session.withTransaction(async () => {
        result = await ShopModel.findOneAndUpdate(
          { _id: shopId, status: transition.from },
          {
            $set: {
              status: transition.to,
              statusChangedAt: new Date(),
              statusChangedBy: actor.subject,
              ...(reason ? { statusReason: reason } : {}),
            },
            ...(!reason ? { $unset: { statusReason: 1 } } : {}),
          },
          { new: true, session },
        ).exec();
        if (!result) {
          const existing = await ShopModel.findById(shopId).select('status').session(session).lean().exec();
          if (!existing) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND');
          throw new AppError(409, `Cannot ${action} a shop in ${existing.status} status`, 'INVALID_SHOP_STATUS_TRANSITION');
        }
        await recordAuditEvent({
          ...audit,
          actor,
          shopId,
          action: `shop.${action}d`,
          targetType: 'shop',
          targetId: shopId,
          metadata: {
            previousStatus: transition.from,
            newStatus: transition.to,
            ...(reason ? { reason } : {}),
          },
        }, session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  },
};
