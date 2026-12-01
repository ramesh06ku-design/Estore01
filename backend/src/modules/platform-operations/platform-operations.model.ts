import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const platformSettingsSchema = new Schema({
  _id: { type: String, required: true, default: 'global' }, displayName: { type: String, required: true, default: 'EStore Website', maxlength: 120 },
  branding: { logoUrl: { type: String, maxlength: 2000 }, faviconUrl: { type: String, maxlength: 2000 } }, supportEmail: { type: String, lowercase: true, trim: true, maxlength: 320 },
  supportPhone: { type: String, maxlength: 30 }, supportUrl: { type: String, maxlength: 2000 }, defaultTimezone: { type: String, enum: ['Asia/Kolkata'], required: true, default: 'Asia/Kolkata' },
  supportedCurrencies: { type: [String], enum: ['INR'], required: true, default: ['INR'] }, maintenanceMode: { type: Boolean, required: true, default: false }, maintenanceMessage: { type: String, maxlength: 500 },
  shopRegistrationEnabled: { type: Boolean, required: true, default: true }, publicStorefrontEnabled: { type: Boolean, required: true, default: true }, checkoutEnabled: { type: Boolean, required: true, default: true }, paymentInitiationEnabled: { type: Boolean, required: true, default: true },
  features: { supportTickets: { type: Boolean, required: true, default: true } }, operationalLimits: { supportRequestsPerShop: { type: Number, required: true, min: 1, max: 1000, default: 50 } },
  revision: { type: Number, required: true, min: 0, default: 0 }, updatedBy: { type: Schema.Types.ObjectId, ref: 'PlatformAdmin' },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

const supportTicketSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, ticketNumber: { type: String, required: true, unique: true }, subject: { type: String, required: true, maxlength: 200 },
  category: { type: String, enum: ['technical', 'account', 'billing_question', 'shipping', 'other'], required: true }, priority: { type: String, enum: ['low', 'normal', 'high'], required: true, default: 'normal' },
  status: { type: String, enum: ['open', 'in_progress', 'waiting_on_shop', 'resolved', 'closed'], required: true, default: 'open' }, createdBy: { type: Schema.Types.ObjectId, required: true, ref: 'ShopMember' }, assignedTo: { type: Schema.Types.ObjectId, ref: 'PlatformAdmin' },
  lastMessageAt: { type: Date, required: true }, messageCount: { type: Number, required: true, min: 0, default: 0 }, resolvedAt: Date, closedAt: Date,
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
supportTicketSchema.index({ shopId: 1, createdAt: -1, _id: -1 }, { name: 'support_by_shop' }); supportTicketSchema.index({ status: 1, priority: 1, updatedAt: -1, _id: -1 }, { name: 'platform_support_queue' }); supportTicketSchema.index({ assignedTo: 1, status: 1, updatedAt: -1 }, { name: 'support_by_assignee' }); supportTicketSchema.index({ category: 1, status: 1, priority: 1, createdAt: -1, _id: -1 }, { name: 'platform_support_filtered' });

const supportMessageSchema = new Schema({ ticketId: { type: Schema.Types.ObjectId, required: true, ref: 'SupportTicket' }, shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, authorId: { type: Schema.Types.ObjectId, required: true }, authorRole: { type: String, enum: ['super_admin', 'shop_owner', 'shop_admin'], required: true }, body: { type: String, required: true, maxlength: 5000 } }, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
supportMessageSchema.index({ ticketId: 1, createdAt: 1, _id: 1 }, { name: 'support_message_timeline' }); supportMessageSchema.index({ shopId: 1, createdAt: -1 }, { name: 'support_messages_by_shop' });

export type PlatformSettings = InferSchemaType<typeof platformSettingsSchema>; export const PlatformSettingsModel = (models.PlatformSettings as Model<PlatformSettings> | undefined) ?? model<PlatformSettings>('PlatformSettings', platformSettingsSchema);
export type SupportTicket = InferSchemaType<typeof supportTicketSchema>; export const SupportTicketModel = (models.SupportTicket as Model<SupportTicket> | undefined) ?? model<SupportTicket>('SupportTicket', supportTicketSchema);
export type SupportMessage = InferSchemaType<typeof supportMessageSchema>; export const SupportMessageModel = (models.SupportMessage as Model<SupportMessage> | undefined) ?? model<SupportMessage>('SupportMessage', supportMessageSchema);
