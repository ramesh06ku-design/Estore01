import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const shopMemberSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  emailNormalized: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, required: true, trim: true, maxlength: 120 },
  role: { type: String, enum: ['shop_owner', 'shop_admin'], required: true },
  status: { type: String, enum: ['active', 'disabled'], default: 'active', required: true },
  emailVerifiedAt: { type: Date },
  passwordChangedAt: { type: Date },
  lastLoginAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shopMemberSchema.index({ shopId: 1, emailNormalized: 1 }, { unique: true, name: 'unique_shop_member_email_per_shop' });
shopMemberSchema.index({ shopId: 1, role: 1, status: 1 }, { name: 'members_by_shop_role' });

export type ShopMember = InferSchemaType<typeof shopMemberSchema>;
export const ShopMemberModel = (models.ShopMember as Model<ShopMember> | undefined)
  ?? model<ShopMember>('ShopMember', shopMemberSchema);
