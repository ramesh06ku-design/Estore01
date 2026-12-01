import mongoose, { Types } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { AuditEventModel } from '../audit/audit.model.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { PlatformAdminModel } from '../auth/platform-admin.model.js';
import { ShopMemberModel } from '../auth/shop-member.model.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { MediaCleanupModel } from '../media/media-cleanup.model.js';
import { ReconciliationExceptionModel } from '../payments/payment.model.js';
import { RefundReconciliationExceptionModel } from '../refunds/refund.model.js';
import { CarrierWebhookEventModel, ShipmentModel } from '../shipments/shipment.model.js';
import { ShopModel } from '../shops/shop.model.js';
import { PlatformSettingsModel, SupportMessageModel, SupportTicketModel } from './platform-operations.model.js';

type Page = { limit: number; cursor?: string | undefined };
const oid = (value: string) => new Types.ObjectId(value);
const defaults = { _id: 'global', displayName: 'EStore Website', defaultTimezone: 'Asia/Kolkata', supportedCurrencies: ['INR'], maintenanceMode: false, shopRegistrationEnabled: true, publicStorefrontEnabled: true, checkoutEnabled: true, paymentInitiationEnabled: true, features: { supportTickets: true }, operationalLimits: { supportRequestsPerShop: 50 } } as const;

export async function getPlatformSettings() { return PlatformSettingsModel.findByIdAndUpdate('global', { $setOnInsert: defaults }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean(); }

const sensitiveMetadataKey = /password|secret|token|credential|authorization|cookie|session|api.?key|private.?key|evidence|payload|hash|card.?number|cvv|customer.?email|customer.?phone|customer.?address/i;
function safeMetadata(value: unknown, depth = 0): unknown {
  if (depth > 4) return undefined;
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => safeMetadata(item, depth + 1)).filter((item) => item !== undefined);
  if (!value || typeof value !== 'object') return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (sensitiveMetadataKey.test(key)) continue;
    const safe = safeMetadata(item, depth + 1); if (safe !== undefined) result[key] = safe;
  }
  return result;
}
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function supportContext(rows: Array<Record<string, unknown>>) {
  const shopIds = [...new Set(rows.map((row) => String(row.shopId)))];
  const creatorIds = [...new Set(rows.map((row) => String(row.createdBy)))];
  const assigneeIds = [...new Set(rows.flatMap((row) => row.assignedTo ? [String(row.assignedTo)] : []))];
  const [shops, creators, assignees] = await Promise.all([
    ShopModel.find({ _id: { $in: shopIds.map(oid) } }).select('name slug status').lean(),
    ShopMemberModel.find({ _id: { $in: creatorIds.map(oid) } }).select('displayName emailNormalized role').lean(),
    PlatformAdminModel.find({ _id: { $in: assigneeIds.map(oid) } }).select('displayName emailNormalized status').lean(),
  ]);
  const byId = <T extends { _id: unknown }>(items: T[]) => new Map(items.map((item) => [String(item._id), item]));
  const shopMap = byId(shops); const creatorMap = byId(creators); const assigneeMap = byId(assignees);
  return rows.map((row) => ({ ...row, shop: shopMap.get(String(row.shopId)) ?? null, requester: creatorMap.get(String(row.createdBy)) ?? null, assignee: row.assignedTo ? assigneeMap.get(String(row.assignedTo)) ?? null : null }));
}

async function auditContext(rows: Array<Record<string, unknown>>) {
  const shopIds = [...new Set(rows.flatMap((row) => row.shopId ? [String(row.shopId)] : []))];
  const platformActorIds = [...new Set(rows.flatMap((row) => row.actorId && row.actorRole === 'super_admin' ? [String(row.actorId)] : []))];
  const shopActorIds = [...new Set(rows.flatMap((row) => row.actorId && ['shop_owner', 'shop_admin'].includes(String(row.actorRole)) ? [String(row.actorId)] : []))];
  const [shops, platformActors, shopActors] = await Promise.all([
    ShopModel.find({ _id: { $in: shopIds.map(oid) } }).select('name slug status').lean(),
    PlatformAdminModel.find({ _id: { $in: platformActorIds.map(oid) } }).select('displayName status').lean(),
    ShopMemberModel.find({ _id: { $in: shopActorIds.map(oid) } }).select('displayName role status').lean(),
  ]);
  const map = <T extends { _id: unknown }>(items: T[]) => new Map(items.map((item) => [String(item._id), item]));
  const shopsById = map(shops); const actorsById = new Map([...map(platformActors), ...map(shopActors)]);
  return rows.map((row) => ({ ...row, metadata: safeMetadata(row.metadata), shop: row.shopId ? shopsById.get(String(row.shopId)) ?? null : null, actor: row.actorId ? actorsById.get(String(row.actorId)) ?? null : null }));
}

export const platformOperationsService = {
  settings: getPlatformSettings,
  async updateSettings(input: Record<string, unknown>, actor: AuthPrincipal, audit: AuditContext) {
    await getPlatformSettings(); const session = await mongoose.startSession();
    const { expectedRevision, reason, ...settings } = input; const set: Record<string, unknown> = { updatedBy: actor.subject };
    for (const [key, value] of Object.entries(settings)) { if (value && typeof value === 'object' && !Array.isArray(value)) for (const [nestedKey, nestedValue] of Object.entries(value)) set[`${key}.${nestedKey}`] = nestedValue; else set[key] = value; }
    try { let result: InstanceType<typeof PlatformSettingsModel> | null = null; await session.withTransaction(async () => { result = await PlatformSettingsModel.findOneAndUpdate({ _id: 'global', ...(typeof expectedRevision === 'number' ? { revision: expectedRevision } : {}) }, { $set: set, $inc: { revision: 1 } }, { new: true, runValidators: true, session }); if (!result) throw new AppError(409, 'Platform settings were changed by another administrator', 'SETTINGS_REVISION_CONFLICT'); await recordAuditEvent({ ...audit, actor, action: 'platform.settings_updated', targetType: 'platform_settings', targetId: 'global', metadata: { fields: Object.keys(settings).sort().join(','), revision: result.revision, ...(typeof reason === 'string' ? { reason } : {}) } }, session); }); return result;
    } finally { await session.endSession(); }
  },
  async audit(input: Page & { shopId?: string | undefined; actorId?: string | undefined; actorRole?: string | undefined; action?: string | undefined; category?: string | undefined; targetType?: string | undefined; targetId?: string | undefined; from?: Date | undefined; to?: Date | undefined }) {
    const filter: Record<string, unknown> = {};
    if (input.cursor) filter._id = { $lt: oid(input.cursor) }; if (input.shopId) filter.shopId = oid(input.shopId); if (input.actorId) filter.actorId = oid(input.actorId);
    if (input.actorRole) filter.actorRole = input.actorRole; if (input.targetType) filter.targetType = input.targetType; if (input.targetId) filter.targetId = input.targetId;
    if (input.action) filter.action = input.action; else if (input.category) filter.action = { $regex: `^${escapeRegex(input.category)}\\.` };
    if (input.from || input.to) filter.createdAt = { ...(input.from ? { $gte: input.from } : {}), ...(input.to ? { $lte: input.to } : {}) };
    const rows = await AuditEventModel.find(filter).select('actorId actorRole actorDomain shopId action targetType targetId metadata requestId createdAt').sort({ _id: -1 }).limit(input.limit).lean();
    return { items: await auditContext(rows as unknown as Array<Record<string, unknown>>), nextCursor: rows.length === input.limit ? String(rows.at(-1)!._id) : null };
  },
  async auditEvent(id: string) { const row = await AuditEventModel.findById(id).select('actorId actorRole actorDomain shopId action targetType targetId metadata requestId createdAt').lean(); if (!row) throw new AppError(404, 'Audit event not found', 'AUDIT_EVENT_NOT_FOUND'); const [shop, actor] = await Promise.all([row.shopId ? ShopModel.findById(row.shopId).select('name slug status').lean() : null, row.actorId && row.actorRole === 'super_admin' ? PlatformAdminModel.findById(row.actorId).select('displayName emailNormalized status').lean() : row.actorId && ['shop_owner','shop_admin'].includes(row.actorRole) ? ShopMemberModel.findById(row.actorId).select('displayName emailNormalized role status').lean() : null]); return { ...row, metadata: safeMetadata(row.metadata), shop, actor }; },
  async assignees() { return PlatformAdminModel.find({ status: 'active' }).select('displayName emailNormalized status').sort({ displayName: 1, _id: 1 }).limit(100).lean(); },
  async createTicket(shopId: string, actor: AuthPrincipal, input: { subject: string; category: string; priority: string; message: string }, audit: AuditContext) {
    const settings = await getPlatformSettings(); if (settings?.features?.supportTickets === false) throw new AppError(503, 'Support requests are unavailable', 'SUPPORT_DISABLED');
    const openCount = await SupportTicketModel.countDocuments({ shopId: oid(shopId), status: { $ne: 'closed' } }); if (openCount >= (settings?.operationalLimits?.supportRequestsPerShop ?? 50)) throw new AppError(409, 'Support request limit reached', 'SUPPORT_LIMIT_REACHED');
    const session = await mongoose.startSession(); try { let result: unknown; await session.withTransaction(async () => {
      const id = new Types.ObjectId(); const now = new Date(); const ticket = await SupportTicketModel.create([{ _id: id, shopId: oid(shopId), ticketNumber: `SUP-${id.toString().slice(-10).toUpperCase()}`, subject: input.subject, category: input.category, priority: input.priority, createdBy: oid(actor.subject), lastMessageAt: now, messageCount: 1 }], { session });
      await SupportMessageModel.create([{ ticketId: id, shopId: oid(shopId), authorId: oid(actor.subject), authorRole: actor.role, body: input.message }], { session });
      await recordAuditEvent({ ...audit, actor, shopId, action: 'support.ticket_created', targetType: 'support_ticket', targetId: String(id), metadata: { category: input.category, priority: input.priority } }, session); result = ticket[0];
    }); return result; } finally { await session.endSession(); }
  },
  async tickets(input: Page & { search?: string | undefined; status?: string | undefined; priority?: string | undefined; category?: string | undefined; shopId?: string | undefined; assignedTo?: string | undefined; from?: Date | undefined; to?: Date | undefined }, tenantShopId?: string) {
    const filter: Record<string, unknown> = { ...(tenantShopId ? { shopId: oid(tenantShopId) } : input.shopId ? { shopId: oid(input.shopId) } : {}), ...(input.status ? { status: input.status } : {}), ...(input.priority ? { priority: input.priority } : {}), ...(input.category ? { category: input.category } : {}), ...(input.assignedTo ? { assignedTo: oid(input.assignedTo) } : {}), ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}) };
    if (input.search) { const search = escapeRegex(input.search); filter.$or = [{ ticketNumber: { $regex: search, $options: 'i' } }, { subject: { $regex: search, $options: 'i' } }]; }
    if (input.from || input.to) filter.createdAt = { ...(input.from ? { $gte: input.from } : {}), ...(input.to ? { $lte: input.to } : {}) };
    const rows = await SupportTicketModel.find(filter).select('-__v').sort({ _id: -1 }).limit(input.limit).lean(); const items = tenantShopId ? rows : await supportContext(rows as unknown as Array<Record<string, unknown>>); return { items, nextCursor: rows.length === input.limit ? String(rows.at(-1)!._id) : null };
  },
  async ticket(id: string, tenantShopId?: string) { const ticket = await SupportTicketModel.findOne({ _id: oid(id), ...(tenantShopId ? { shopId: oid(tenantShopId) } : {}) }).select('-__v').lean(); if (!ticket) throw new AppError(404, 'Support request not found', 'SUPPORT_NOT_FOUND'); const messages = await SupportMessageModel.find({ ticketId: ticket._id }).select('authorId authorRole body createdAt').sort({ _id: 1 }).limit(100).lean(); if (tenantShopId) return { ticket, messages, messagesTruncated: ticket.messageCount > messages.length }; const enriched = (await supportContext([ticket as unknown as Record<string, unknown>]))[0] ?? ticket; const adminIds = messages.filter((message) => message.authorRole === 'super_admin').map((message) => message.authorId); const admins = await PlatformAdminModel.find({ _id: { $in: adminIds } }).select('displayName').lean(); const adminNames = new Map(admins.map((admin) => [String(admin._id), admin.displayName])); return { ticket: enriched, messages: messages.map((message) => ({ ...message, authorName: message.authorRole === 'super_admin' ? adminNames.get(String(message.authorId)) ?? 'Platform administrator' : String('requester' in enriched && enriched.requester && typeof enriched.requester === 'object' && 'displayName' in enriched.requester ? enriched.requester.displayName : 'Shop administrator') })), messagesTruncated: ticket.messageCount > messages.length }; },
  async addMessage(id: string, actor: AuthPrincipal, message: string, audit: AuditContext, tenantShopId?: string) {
    const session = await mongoose.startSession(); try { let result: unknown; await session.withTransaction(async () => { const ticket = await SupportTicketModel.findOne({ _id: oid(id), ...(tenantShopId ? { shopId: oid(tenantShopId) } : {}) }).session(session); if (!ticket) throw new AppError(404, 'Support request not found', 'SUPPORT_NOT_FOUND'); if (ticket.status === 'closed') throw new AppError(409, 'Closed support requests cannot receive messages', 'SUPPORT_CLOSED'); const created = await SupportMessageModel.create([{ ticketId: ticket._id, shopId: ticket.shopId, authorId: oid(actor.subject), authorRole: actor.role, body: message }], { session }); ticket.lastMessageAt = new Date(); ticket.messageCount += 1; await ticket.save({ session }); await recordAuditEvent({ ...audit, actor, shopId: String(ticket.shopId), action: 'support.message_added', targetType: 'support_ticket', targetId: id }, session); result = created[0]; }); return result; } finally { await session.endSession(); }
  },
  async updateTicket(id: string, input: { status?: string | undefined; assignedTo?: string | null | undefined; note: string }, actor: AuthPrincipal, audit: AuditContext) {
    const ticket = await SupportTicketModel.findById(id); if (!ticket) throw new AppError(404, 'Support request not found', 'SUPPORT_NOT_FOUND');
    if (input.assignedTo) { const assignee = await PlatformAdminModel.exists({ _id: oid(input.assignedTo), status: 'active' }); if (!assignee) throw new AppError(404, 'Active assignee not found', 'ASSIGNEE_NOT_FOUND'); ticket.assignedTo = oid(input.assignedTo); } else if (input.assignedTo === null) ticket.set('assignedTo', undefined);
    if (input.status) { const allowed: Record<string, string[]> = { open: ['in_progress','closed'], in_progress: ['waiting_on_shop','resolved','closed'], waiting_on_shop: ['in_progress','resolved','closed'], resolved: ['in_progress','closed'], closed: [] }; if (!allowed[ticket.status]?.includes(input.status)) throw new AppError(409, 'Invalid support status transition', 'INVALID_SUPPORT_TRANSITION'); ticket.status = input.status as typeof ticket.status; if (input.status === 'resolved') ticket.resolvedAt = new Date(); if (input.status === 'closed') ticket.closedAt = new Date(); }
    await ticket.save(); await recordAuditEvent({ ...audit, actor, shopId: String(ticket.shopId), action: 'support.ticket_updated', targetType: 'support_ticket', targetId: id, metadata: { status: ticket.status, note: input.note, assigned: Boolean(ticket.assignedTo) } }); return ticket;
  },
  providers() { return { cloudinary: { mode: env.MEDIA_PROVIDER, enabled: env.MEDIA_PROVIDER === 'cloudinary', configured: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET), connectivityTested: false }, cashfree: { enabled: env.CASHFREE_ENABLED === 'true', environment: env.CASHFREE_ENVIRONMENT, configured: Boolean(env.CASHFREE_CLIENT_ID && env.CASHFREE_CLIENT_SECRET), productionApproved: env.CASHFREE_PRODUCTION_COLLECTION_ENABLED === 'true' && env.CASHFREE_SETTLEMENT_APPROVED === 'true', connectivityTested: false }, razorpay: { enabled: env.RAZORPAY_ENABLED === 'true', configured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET), connectivityTested: false }, shiprocket: { mode: env.SHIPROCKET_MODE, configured: Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD && env.SHIPROCKET_WEBHOOK_TOKEN), liveOperationsEnabled: env.SHIPROCKET_LIVE_OPERATIONS_ENABLED === 'true', connectivityTested: false } }; },
  async operations() { const [settings, payments, refunds, shipmentRetries, carrierEvents, mediaCleanup, recentAudit] = await Promise.all([getPlatformSettings(), ReconciliationExceptionModel.countDocuments({ status: { $in: ['open','retrying','dead_letter'] } }), RefundReconciliationExceptionModel.countDocuments({ status: { $in: ['open','retrying','dead_letter'] } }), ShipmentModel.countDocuments({ fulfillmentType: 'shiprocket', 'retry.status': { $in: ['active','dead'] }, nextReconciliationAt: { $lte: new Date() } }), CarrierWebhookEventModel.countDocuments({ status: { $in: ['failed','dead'] } }), MediaCleanupModel.countDocuments({ status: { $in: ['pending','failed'] } }), AuditEventModel.find().select('actorRole action targetType targetId shopId createdAt').sort({ _id: -1 }).limit(20).lean()]); return { platform: { maintenanceMode: settings?.maintenanceMode ?? false, shopRegistrationEnabled: settings?.shopRegistrationEnabled ?? true, publicStorefrontEnabled: settings?.publicStorefrontEnabled ?? true, checkoutEnabled: settings?.checkoutEnabled ?? true, paymentInitiationEnabled: settings?.paymentInitiationEnabled ?? true }, queues: { paymentReconciliationExceptions: payments, refundReconciliationExceptions: refunds, shipmentReconciliationDueOrDead: shipmentRetries, carrierWebhookFailures: carrierEvents, mediaCleanupPendingOrFailed: mediaCleanup }, workers: { billingAssessment: { availability: 'unavailable', reason: 'No persistent worker-run evidence exists' }, subscriptionTransitions: { availability: 'unavailable', reason: 'No persistent worker-run evidence exists' }, lastSuccessfulRun: null }, recentAudit }; },
};
