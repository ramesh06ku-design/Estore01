import type { ClientSession } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { ShopModel } from '../shops/shop.model.js';
import { PlanModel, ShopUsageModel } from './plan.model.js';

const defaults = {
  free: { code: 'free', name: 'Free', monthlyPricePaise: 0, limits: { publishedProducts: 100, imagesPerProduct: 3, variantsPerProduct: 100 }, features: {} },
  premium: { code: 'premium', name: 'Premium', monthlyPricePaise: 99_900, limits: { publishedProducts: 500, imagesPerProduct: 5, variantsPerProduct: 100 }, features: { productVideo: true, advancedReporting: true, premiumThemes: true, csvImportExport: true } },
} as const;

export async function getEntitlementsReadOnly(shopId: string) {
  const shop = await ShopModel.findById(shopId).select('planCode').lean().exec();
  if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND');
  const plan = await PlanModel.findOne({ code: shop.planCode, active: true }).lean().exec();
  return plan ?? defaults[shop.planCode as keyof typeof defaults] ?? defaults.free;
}

export async function getEntitlements(shopId: string) {
  const shop = await ShopModel.findById(shopId).select('planCode').lean().exec();
  if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND');
  let plan = await PlanModel.findOne({ code: shop.planCode, active: true }).lean().exec();
  if (!plan) plan = await PlanModel.findOneAndUpdate({ code: shop.planCode }, { $setOnInsert: defaults[shop.planCode as keyof typeof defaults] ?? defaults.free }, { upsert: true, new: true }).lean().exec();
  return plan!;
}

export async function claimPublishedProduct(shopId: string, limit: number, session: ClientSession): Promise<void> {
  await ShopUsageModel.updateOne({ shopId }, { $setOnInsert: { shopId, publishedProducts: 0 } }, { upsert: true, session });
  const usage = await ShopUsageModel.findOneAndUpdate(
    { shopId, publishedProducts: { $lt: limit } }, { $inc: { publishedProducts: 1 } }, { new: true, session },
  ).exec();
  if (!usage) throw new AppError(409, 'Published product allowance reached', 'PRODUCT_QUOTA_EXCEEDED');
}

export async function releasePublishedProduct(shopId: string, session: ClientSession): Promise<void> {
  await ShopUsageModel.updateOne({ shopId, publishedProducts: { $gt: 0 } }, { $inc: { publishedProducts: -1 } }, { session }).exec();
}
