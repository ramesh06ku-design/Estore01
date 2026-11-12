import { Schema, model, models, type InferSchemaType, type Model } from 'mongoose';

export const shopStatuses = ['pending', 'active', 'rejected', 'suspended', 'deletion_requested', 'deleting', 'deleted'] as const;

const shopSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/ },
  status: { type: String, enum: shopStatuses, default: 'pending', required: true },
  planCode: { type: String, default: 'free', required: true, lowercase: true },
  statusReason: { type: String, maxlength: 500 },
  statusChangedAt: { type: Date },
  statusChangedBy: { type: Schema.Types.ObjectId, ref: 'PlatformAdmin' },
  deletionRequestedAt: { type: Date },
  deletedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shopSchema.index({ slug: 1 }, { unique: true, name: 'unique_shop_slug' });
shopSchema.index({ status: 1, createdAt: -1 }, { name: 'shops_by_status' });
shopSchema.index({ name: 'text', slug: 'text' }, { name: 'shop_search_text', weights: { slug: 10, name: 5 } });

export type Shop = InferSchemaType<typeof shopSchema>;
export const ShopModel = (models.Shop as Model<Shop> | undefined) ?? model<Shop>('Shop', shopSchema);
