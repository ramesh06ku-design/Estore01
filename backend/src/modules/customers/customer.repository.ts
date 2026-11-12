import { CustomerModel } from './customer.model.js';

export const customerRepository = {
  async create(shopId: string, input: { emailNormalized: string; passwordHash: string; displayName: string }) {
    return CustomerModel.create({ shopId, ...input });
  },

  async findForAuthentication(shopId: string, emailNormalized: string) {
    return CustomerModel.findOne({ shopId, emailNormalized }).select('+passwordHash').exec();
  },

  async findActiveById(shopId: string, customerId: string) {
    return CustomerModel.findOne({ _id: customerId, shopId, status: 'active' }).lean().exec();
  },

  async recordLogin(shopId: string, customerId: string) {
    await CustomerModel.updateOne({ _id: customerId, shopId }, { $set: { lastLoginAt: new Date() } }).exec();
  },
};
