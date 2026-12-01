import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const planSchema = new Schema({
  code: { type: String, required: true, unique: true, lowercase: true },
  name: { type: String, required: true },
  monthlyPricePaise: { type: Number, required: true, min: 0 },
  limits: {
    publishedProducts: { type: Number, required: true, min: 0 },
    imagesPerProduct: { type: Number, required: true, min: 0 },
    variantsPerProduct: { type: Number, required: true, min: 0 },
  },
  features: {
    productVideo: { type: Boolean, default: false },
    advancedReporting: { type: Boolean, default: false },
    premiumThemes: { type: Boolean, default: false },
    csvImportExport: { type: Boolean, default: false },
  },
  active: { type: Boolean, default: true },
}, { timestamps: true, strict: 'throw' });
export type Plan = InferSchemaType<typeof planSchema>;
export const PlanModel = (models.Plan as Model<Plan> | undefined) ?? model<Plan>('Plan', planSchema);

const usageSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, unique: true, ref: 'Shop' },
  publishedProducts: { type: Number, default: 0, min: 0 },
}, { timestamps: true, strict: 'throw' });
export type ShopUsage = InferSchemaType<typeof usageSchema>;
export const ShopUsageModel = (models.ShopUsage as Model<ShopUsage> | undefined) ?? model<ShopUsage>('ShopUsage', usageSchema);
