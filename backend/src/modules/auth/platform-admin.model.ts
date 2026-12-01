import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const platformAdminSchema = new Schema({
  emailNormalized: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: ['active', 'disabled'], default: 'active', required: true },
  emailVerifiedAt: { type: Date },
  passwordChangedAt: { type: Date },
  lastLoginAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

platformAdminSchema.index({ emailNormalized: 1 }, { unique: true, name: 'unique_platform_admin_email' });

export type PlatformAdmin = InferSchemaType<typeof platformAdminSchema>;
export const PlatformAdminModel = (models.PlatformAdmin as Model<PlatformAdmin> | undefined)
  ?? model<PlatformAdmin>('PlatformAdmin', platformAdminSchema);
