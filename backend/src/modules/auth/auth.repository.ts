import { PlatformAdminModel } from './platform-admin.model.js';
import { ShopMemberModel } from './shop-member.model.js';

export const authRepository = {
  async findPlatformAdmin(emailNormalized: string) {
    return PlatformAdminModel.findOne({ emailNormalized }).select('+passwordHash').exec();
  },

  async recordPlatformLogin(id: string) {
    await PlatformAdminModel.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } }).exec();
  },

  async findShopMember(shopId: string, emailNormalized: string) {
    return ShopMemberModel.findOne({ shopId, emailNormalized }).select('+passwordHash').exec();
  },

  async createShopOwner(shopId: string, input: { emailNormalized: string; passwordHash: string; displayName: string }) {
    return ShopMemberModel.create({ shopId, role: 'shop_owner', ...input });
  },

  async recordShopMemberLogin(shopId: string, id: string) {
    await ShopMemberModel.updateOne({ _id: id, shopId }, { $set: { lastLoginAt: new Date() } }).exec();
  },
};
