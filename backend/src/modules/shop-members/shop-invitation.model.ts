import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const shopInvitationSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  emailNormalized: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ['shop_owner', 'shop_admin'], required: true },
  invitedBy: { type: Schema.Types.ObjectId, required: true, ref: 'ShopMember' },
  tokenHash: { type: String, required: true, unique: true, select: false },
  status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending', required: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date },
  acceptedMemberId: { type: Schema.Types.ObjectId, ref: 'ShopMember' },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shopInvitationSchema.index(
  { shopId: 1, emailNormalized: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' }, name: 'unique_pending_invitation_per_email' },
);
shopInvitationSchema.index({ shopId: 1, status: 1, createdAt: -1 }, { name: 'invitations_by_shop_status' });
shopInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'invitation_expiry_ttl' });

export type ShopInvitation = InferSchemaType<typeof shopInvitationSchema>;
export const ShopInvitationModel = (models.ShopInvitation as Model<ShopInvitation> | undefined)
  ?? model<ShopInvitation>('ShopInvitation', shopInvitationSchema);
