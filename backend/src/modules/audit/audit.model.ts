import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const auditEventSchema = new Schema({
  actorId: { type: Schema.Types.ObjectId },
  actorRole: { type: String, enum: ['anonymous', 'super_admin', 'shop_owner', 'shop_admin', 'customer'], required: true },
  actorDomain: { type: String, enum: ['platform', 'shop_member', 'customer', 'system'], required: true },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  action: { type: String, required: true, maxlength: 120 },
  targetType: { type: String, required: true, maxlength: 80 },
  targetId: { type: String, maxlength: 120 },
  requestId: { type: String, required: true, maxlength: 128 },
  metadata: { type: Schema.Types.Mixed },
  expiresAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });

auditEventSchema.index({ shopId: 1, createdAt: -1 }, { name: 'audit_by_shop_time' });
auditEventSchema.index({ actorId: 1, createdAt: -1 }, { name: 'audit_by_actor_time' });
auditEventSchema.index({ targetType: 1, targetId: 1, createdAt: -1 }, { name: 'audit_by_target_time' });
auditEventSchema.index({ action: 1, createdAt: -1 }, { name: 'audit_by_action_time' });
auditEventSchema.index({ createdAt: -1, _id: -1 }, { name: 'platform_audit_time' });
auditEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'audit_optional_retention_ttl' });

export type AuditEvent = InferSchemaType<typeof auditEventSchema>;
export const AuditEventModel = (models.AuditEvent as Model<AuditEvent> | undefined)
  ?? model<AuditEvent>('AuditEvent', auditEventSchema);
