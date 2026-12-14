import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;
const mediaSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true }, resourceType: { type: String,enum: ['product', 'category', 'shop_logo', 'shop_banner'], required: true }, resourceId: { type: Schema.Types.ObjectId, required: true },
  provider: { type: String, enum: ['development', 'cloudinary'], required: true }, providerPublicId: { type: String, required: true, unique: true },
  uploadTokenHash: { type: String, select: false }, status: { type: String, enum: ['pending', 'ready', 'deleting', 'deleted', 'cleanup_pending'], default: 'pending' },
  mimeType: { type: String }, bytes: { type: Number }, width: { type: Number }, height: { type: Number }, deliveryUrl: { type: String },
  position: { type: Number, default: 0 }, primary: { type: Boolean, default: false },
}, { timestamps: true, strict: 'throw' });
mediaSchema.index({ shopId: 1, resourceType: 1, resourceId: 1, status: 1, position: 1 }, { name: 'media_by_resource' });
export type MediaAsset = InferSchemaType<typeof mediaSchema>;
export const MediaAssetModel = (models.MediaAsset as Model<MediaAsset> | undefined) ?? model<MediaAsset>('MediaAsset', mediaSchema);
