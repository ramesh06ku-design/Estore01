import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const authActionTokenSchema = new Schema({
  purpose: { type: String, enum: ['password_reset', 'email_verification'], required: true },
  domain: { type: String, enum: ['platform', 'shop_member', 'customer'], required: true },
  subjectId: { type: Schema.Types.ObjectId, required: true },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  emailNormalized: { type: String, required: true, lowercase: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date },
}, { timestamps: true, strict: 'throw' });

authActionTokenSchema.index(
  { subjectId: 1, domain: 1, purpose: 1, consumedAt: 1 },
  { name: 'action_tokens_by_identity' },
);
authActionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'action_token_expiry_ttl' });

export type AuthActionToken = InferSchemaType<typeof authActionTokenSchema>;
export const AuthActionTokenModel = (models.AuthActionToken as Model<AuthActionToken> | undefined)
  ?? model<AuthActionToken>('AuthActionToken', authActionTokenSchema);
