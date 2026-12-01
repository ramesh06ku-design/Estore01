import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const authSessionSchema = new Schema({
  familyId: { type: String, required: true, unique: true },
  domain: { type: String, enum: ['platform', 'shop_member', 'customer'], required: true },
  subjectId: { type: Schema.Types.ObjectId, required: true },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  role: { type: String, enum: ['super_admin', 'shop_owner', 'shop_admin', 'customer'], required: true },
  currentTokenHash: { type: String, required: true, unique: true, select: false },
  previousTokenHashes: { type: [String], default: [], select: false },
  expiresAt: { type: Date, required: true },
  lastUsedAt: { type: Date, required: true },
  revokedAt: { type: Date },
  revocationReason: { type: String, maxlength: 80 },
}, { timestamps: true, strict: 'throw' });

authSessionSchema.index({ subjectId: 1, domain: 1, shopId: 1, revokedAt: 1 }, { name: 'sessions_by_identity' });
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'session_expiry_ttl' });
authSessionSchema.index({ previousTokenHashes: 1 }, { name: 'session_consumed_token_lookup' });

export type AuthSession = InferSchemaType<typeof authSessionSchema>;
export const AuthSessionModel = (models.AuthSession as Model<AuthSession> | undefined)
  ?? model<AuthSession>('AuthSession', authSessionSchema);
