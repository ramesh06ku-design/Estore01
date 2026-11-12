import { Types } from 'mongoose';
import { ShopModel, type Shop } from './shop.model.js';

export interface CreateShopRecord {
  name: string;
  slug: string;
  status?: Shop['status'];
}

export const shopRepository = {
  async create(input: CreateShopRecord) {
    return ShopModel.create(input);
  },

  async findBySlug(slug: string) {
    return ShopModel.findOne({ slug }).lean().exec();
  },

  async findById(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    return ShopModel.findById(id).lean().exec();
  },

  async list(input: { limit: number; cursor?: string | undefined; status?: Shop['status'] | undefined; search?: string | undefined }) {
    const filter = {
      ...(input.cursor && Types.ObjectId.isValid(input.cursor) ? { _id: { $lt: new Types.ObjectId(input.cursor) } } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.search ? { $text: { $search: input.search } } : {}),
    };
    return ShopModel.find(filter).sort({ _id: -1 }).limit(input.limit).lean().exec();
  },

  async deleteProvisioningFailure(id: string) {
    return ShopModel.deleteOne({ _id: id, status: 'pending' }).exec();
  },
};
