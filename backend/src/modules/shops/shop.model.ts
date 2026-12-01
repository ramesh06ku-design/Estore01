import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const shopStatuses = ['pending', 'active', 'rejected', 'suspended', 'deletion_requested', 'deleting', 'deleted'] as const;

const shopSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/ },
  status: { type: String, enum: shopStatuses, default: 'pending', required: true },
  planCode: { type: String, default: 'free', required: true, lowercase: true },
  description: { type: String, maxlength: 2000 },
  logoMediaId: { type: Schema.Types.ObjectId, ref: 'MediaAsset' }, bannerMediaId: { type: Schema.Types.ObjectId, ref: 'MediaAsset' },
  contactEmail: { type: String, lowercase: true, trim: true, maxlength: 254 }, contactPhone: { type: String, maxlength: 20 },
  supportEmail: { type: String, lowercase: true, trim: true, maxlength: 254 }, supportPhone: { type: String, maxlength: 20 },
  businessAddress: {
    line1: { type: String, maxlength: 200 }, line2: { type: String, maxlength: 200 }, city: { type: String, maxlength: 100 },
    state: { type: String, maxlength: 100 }, postalCode: { type: String, maxlength: 12 }, countryCode: { type: String, enum: ['IN'] },
  },
  storefrontVisible: { type: Boolean, required: true, default: true }, maintenanceMode: { type: Boolean, required: true, default: false }, maintenanceMessage: { type: String, maxlength: 500 },
  policies: { privacy: { type: String, maxlength: 10000 }, terms: { type: String, maxlength: 10000 }, shipping: { type: String, maxlength: 10000 }, returns: { type: String, maxlength: 10000 } },
  currency: { type: String, enum: ['INR'], required: true, default: 'INR' }, timezone: { type: String, enum: ['Asia/Kolkata'], required: true, default: 'Asia/Kolkata' },
  checkoutPreferences: { orderNotesEnabled: { type: Boolean, required: true, default: false }, customerSupportMessage: { type: String, maxlength: 500 } },
  statusReason: { type: String, maxlength: 500 },
  statusChangedAt: { type: Date },
  statusChangedBy: { type: Schema.Types.ObjectId, ref: 'PlatformAdmin' },
  deletionRequestedAt: { type: Date },
  deletedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shopSchema.index({ slug: 1 }, { unique: true, name: 'unique_shop_slug' });
shopSchema.index({ status: 1, createdAt: -1 }, { name: 'shops_by_status' });
shopSchema.index({ status: 1, _id: -1 }, { name: 'platform_shop_directory_status' });
shopSchema.index({ planCode: 1, _id: -1 }, { name: 'platform_shop_directory_plan' });
shopSchema.index({ name: 'text', slug: 'text' }, { name: 'shop_search_text', weights: { slug: 10, name: 5 } });

export type Shop = InferSchemaType<typeof shopSchema>;
export const ShopModel = (models.Shop as Model<Shop> | undefined) ?? model<Shop>('Shop', shopSchema);
