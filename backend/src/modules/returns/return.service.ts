import { createHash } from 'node:crypto';
import mongoose, { Types, type ClientSession, type FilterQuery } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { InventoryItemModel, InventoryMovementModel } from '../inventory/inventory.model.js';
import { OrderModel } from '../orders/order.model.js';
import { ShipmentModel, ShipmentTrackingEventModel } from '../shipments/shipment.model.js';
import {
  ReturnInspectionEventModel, ReturnItemModel, ReturnRequestModel, ShopReturnSettingsModel, type ReturnRequest,
} from './return.model.js';
import type { CreateReturnInput, DecisionInput, InspectionInput, ReturnListInput, ReturnSettingsInput, ReverseShipmentInput } from './return.validation.js';

const activeAllocationStatuses = ['requested', 'under_review', 'approved', 'pickup_scheduled', 'in_transit', 'received', 'inspection_pending', 'inspected', 'refund_pending', 'refunded', 'closed'];
const transitions: Record<string, string[]> = {
  requested: ['under_review', 'approved', 'rejected'], under_review: ['approved', 'rejected'], approved: ['pickup_scheduled', 'received'],
  pickup_scheduled: ['in_transit', 'approved'], in_transit: ['received', 'pickup_scheduled'], received: ['inspection_pending', 'inspected'],
  inspection_pending: ['inspected'], inspected: ['refund_pending', 'closed'], refund_pending: ['refunded'], refunded: ['closed'],
};

function hashRequest(customerId: string, input: CreateReturnInput): string {
  const items = [...input.items].sort((a, b) => a.orderLineId.localeCompare(b.orderLineId));
  return createHash('sha256').update(JSON.stringify({ customerId, orderId: input.orderId, reason: input.reason, description: input.description ?? '', items })).digest('hex');
}
function duplicateKey(error: unknown): boolean { return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000; }
async function detail(shopId: string, returnId: string, customerId?: string) {
  const request = await ReturnRequestModel.findOne({ _id: returnId, shopId, ...(customerId ? { customerId } : {}) }).lean();
  if (!request) throw new AppError(404, 'Return request not found', 'RETURN_NOT_FOUND');
  const [items, inspections, reverseShipment] = await Promise.all([
    ReturnItemModel.find({ shopId, returnRequestId: request._id }).sort({ _id: 1 }).lean(),
    ReturnInspectionEventModel.find({ shopId, returnRequestId: request._id }).sort({ createdAt: 1 }).lean(),
    request.reverseShipmentId ? ShipmentModel.findOne({ _id: request.reverseShipmentId, shopId, direction: 'reverse' }).lean() : null,
  ]);
  if (!customerId) return { ...request, items, inspections, reverseShipment };
  const safeDecision = request.decision?.outcome ? { outcome: request.decision.outcome, reason: request.decision.reason, decidedAt: request.decision.decidedAt } : undefined;
  const safeInspections = inspections.map(({ actorId: _actorId, notes: _notes, ...inspection }) => inspection);
  const safeReverseShipment = reverseShipment ? {
    id: String(reverseShipment._id), status: reverseShipment.status, courierName: reverseShipment.courierName,
    awbNumber: reverseShipment.awbNumber, pickupReference: reverseShipment.pickupReference,
    createdAt: reverseShipment.createdAt, updatedAt: reverseShipment.updatedAt, deliveredAt: reverseShipment.deliveredAt,
  } : null;
  return { ...request, decision: safeDecision, items, inspections: safeInspections, reverseShipment: safeReverseShipment };
}

async function transitionInSession(request: InstanceType<typeof ReturnRequestModel>, status: string, actor: AuthPrincipal, audit: AuditContext, session: ClientSession, note?: string) {
  if (request.status === status) return;
  if (!transitions[request.status]?.includes(status)) throw new AppError(409, 'Invalid return transition', 'INVALID_RETURN_TRANSITION');
  request.status = status as typeof request.status;
  if (status === 'closed') request.closedAt = new Date();
  await request.save({ session });
  await recordAuditEvent({ ...audit, actor, shopId: String(request.shopId), action: `return.${status}`, targetType: 'return_request', targetId: request.id, metadata: note ? { note } : undefined }, session);
}

export const returnService = {
  async settings(shopId: string) {
    return (await ShopReturnSettingsModel.findOne({ shopId }).lean()) ?? { shopId, enabled: false, returnWindowDays: 7, requireApproval: true, gatewayRefundsEnabled: false, reversePickupEnabled: false, revision: 0 };
  },
  async updateSettings(shopId: string, input: ReturnSettingsInput, actor: AuthPrincipal, audit: AuditContext) {
    const settings = await ShopReturnSettingsModel.findOneAndUpdate({ shopId }, { $set: input, $inc: { revision: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await recordAuditEvent({ ...audit, actor, shopId, action: 'return.settings_updated', targetType: 'return_settings', targetId: settings.id });
    return settings;
  },
  async create(shopId: string, customerId: string, input: CreateReturnInput, actor: AuthPrincipal, audit: AuditContext) {
    const requestHash = hashRequest(customerId, input);
    const existing = await ReturnRequestModel.findOne({ shopId, customerId, requestHash }).lean();
    if (existing) throw new AppError(409, 'An identical return request already exists', 'DUPLICATE_RETURN_REQUEST');
    const session = await mongoose.startSession();
    try {
      let createdId = '';
      await session.withTransaction(async () => {
        const settings = await ShopReturnSettingsModel.findOne({ shopId }).session(session).lean();
        if (!settings?.enabled) throw new AppError(409, 'Returns are not enabled for this shop', 'RETURNS_DISABLED');
        const order = await OrderModel.findOne({ _id: input.orderId, shopId, customerId, paymentStatus: 'paid' }).session(session);
        if (!order) throw new AppError(404, 'Eligible order not found', 'ORDER_NOT_FOUND');
        const shipments = await ShipmentModel.find({ shopId, orderId: order._id, direction: { $ne: 'reverse' }, status: { $in: ['delivered', 'picked_up'] } }).session(session).lean();
        const delivered = new Map<string, number>();
        let latestDelivery = new Date(0);
        for (const shipment of shipments) {
          const completedAt = shipment.deliveredAt ?? shipment.pickupCompletedAt ?? shipment.updatedAt;
          if (completedAt > latestDelivery) latestDelivery = completedAt;
          for (const item of shipment.items) delivered.set(String(item.orderLineId), (delivered.get(String(item.orderLineId)) ?? 0) + item.quantity);
        }
        const deadline = new Date(latestDelivery.getTime() + settings.returnWindowDays * 86_400_000);
        if (!shipments.length || deadline < new Date()) throw new AppError(409, 'The return window has expired or no items were delivered', 'RETURN_NOT_ELIGIBLE');
        const existingItems = await ReturnItemModel.aggregate<{ _id: Types.ObjectId; quantity: number }>([
          { $match: { shopId: order.shopId, orderId: order._id } },
          { $lookup: { from: 'returnrequests', localField: 'returnRequestId', foreignField: '_id', as: 'request' } },
          { $unwind: '$request' }, { $match: { 'request.status': { $in: activeAllocationStatuses } } },
          { $group: { _id: '$orderLineId', quantity: { $sum: '$quantity' } } },
        ]).session(session);
        const claimed = new Map(existingItems.map((item) => [String(item._id), item.quantity]));
        const itemDocs = input.items.map((item) => {
          const line = order.lines.id(item.orderLineId);
          if (!line) throw new AppError(409, 'Return item does not belong to the order', 'RETURN_ITEM_INVALID');
          const available = (delivered.get(item.orderLineId) ?? 0) - (claimed.get(item.orderLineId) ?? 0);
          if (item.quantity > available) throw new AppError(409, 'Return quantity exceeds delivered unreturned quantity', 'RETURN_QUANTITY_EXCEEDED');
          return { line, quantity: item.quantity };
        });
        const revision = order.returnRevision;
        const revisionClaim = await OrderModel.updateOne({ _id: order._id, shopId, returnRevision: revision }, { $inc: { returnRevision: 1 } }, { session });
        if (!revisionClaim.modifiedCount) throw new AppError(409, 'Return allocation changed; retry the request', 'RETURN_CONCURRENCY_CONFLICT');
        const requestId = new Types.ObjectId();
        await ReturnRequestModel.create([{ _id: requestId, shopId, orderId: order._id, customerId, requestHash, reason: input.reason, description: input.description, evidence: input.evidence.map((value) => ({ ...value, addedBy: actor.subject })), policyRevision: settings.revision, returnDeadlineAt: deadline }], { session });
        await ReturnItemModel.create(itemDocs.map(({ line, quantity }) => ({ shopId, returnRequestId: requestId, orderId: order._id, orderLineId: line._id, productId: line.productId, variantId: line.variantId, inventoryItemId: line.inventoryItemId, name: line.name, sku: line.sku, quantity, unitPricePaise: line.unitPricePaise })), { session });
        await recordAuditEvent({ ...audit, actor, shopId, action: 'return.requested', targetType: 'return_request', targetId: String(requestId) }, session);
        createdId = String(requestId);
      });
      return detail(shopId, createdId, customerId);
    } catch (error) {
      if (duplicateKey(error)) throw new AppError(409, 'An identical return request already exists', 'DUPLICATE_RETURN_REQUEST');
      throw error;
    } finally { await session.endSession(); }
  },
  async list(shopId: string, query: ReturnListInput, customerId?: string) {
    const filter: FilterQuery<ReturnRequest> = { shopId, ...(customerId ? { customerId } : {}), ...(query.status ? { status: query.status } : {}), ...(query.cursor ? { _id: { $lt: query.cursor } } : {}) };
    const items = await ReturnRequestModel.find(filter).sort({ _id: -1 }).limit(query.limit).lean();
    return { items, nextCursor: items.length === query.limit ? String(items.at(-1)!._id) : null };
  },
  detail,
  async addEvidence(shopId: string, customerId: string, returnId: string, evidence: { reference: string; kind: string }, actor: AuthPrincipal, audit: AuditContext) {
    const request = await ReturnRequestModel.findOne({ _id: returnId, shopId, customerId, status: { $in: ['requested', 'under_review'] } });
    if (!request) throw new AppError(404, 'Mutable return request not found', 'RETURN_NOT_FOUND');
    if (request.evidence.length >= 10) throw new AppError(409, 'Evidence limit reached', 'RETURN_EVIDENCE_LIMIT');
    request.evidence.push({ ...evidence, addedBy: new Types.ObjectId(actor.subject), addedAt: new Date() } as never); await request.save();
    await recordAuditEvent({ ...audit, actor, shopId, action: 'return.evidence_added', targetType: 'return_request', targetId: returnId });
    return detail(shopId, returnId, customerId);
  },
  async decide(shopId: string, returnId: string, input: DecisionInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const request = await ReturnRequestModel.findOne({ _id: returnId, shopId }).session(session);
        if (!request) throw new AppError(404, 'Return request not found', 'RETURN_NOT_FOUND');
        if (!['requested', 'under_review'].includes(request.status)) throw new AppError(409, 'Return was already decided', 'RETURN_ALREADY_DECIDED');
        request.decision = { outcome: input.decision, reason: input.reason, ...(input.notes ? { notes: input.notes } : {}), actorId: new Types.ObjectId(actor.subject), actorRole: actor.role, decidedAt: new Date() };
        await transitionInSession(request, input.decision, actor, audit, session, input.notes);
      });
      return detail(shopId, returnId);
    } finally { await session.endSession(); }
  },
  async transition(shopId: string, returnId: string, status: string, note: string | undefined, actor: AuthPrincipal, audit: AuditContext) {
    if (!['under_review', 'received', 'inspection_pending', 'closed'].includes(status)) throw new AppError(409, 'Use the dedicated decision, logistics, inspection or refund workflow for this transition', 'DEDICATED_RETURN_WORKFLOW_REQUIRED');
    const session = await mongoose.startSession();
    try { await session.withTransaction(async () => { const request = await ReturnRequestModel.findOne({ _id: returnId, shopId }).session(session); if (!request) throw new AppError(404, 'Return request not found', 'RETURN_NOT_FOUND'); await transitionInSession(request, status, actor, audit, session, note); }); return detail(shopId, returnId); }
    finally { await session.endSession(); }
  },
  async createReverseShipment(shopId: string, returnId: string, input: ReverseShipmentInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const request = await ReturnRequestModel.findOne({ _id: returnId, shopId, status: 'approved' }).session(session);
        if (!request) throw new AppError(409, 'Approved return request not found', 'RETURN_NOT_APPROVED');
        if (request.reverseShipmentId) throw new AppError(409, 'Reverse shipment already exists', 'REVERSE_SHIPMENT_EXISTS');
        const settings = await ShopReturnSettingsModel.findOne({ shopId }).session(session).lean();
        if (!settings?.reversePickupEnabled) throw new AppError(409, 'Reverse pickup is disabled', 'REVERSE_PICKUP_DISABLED');
        if (input.fulfillmentType === 'shiprocket') throw new AppError(409, 'Shiprocket reverse pickup requires account approval and explicit provider support', 'REVERSE_PROVIDER_NOT_ENABLED');
        const [order, items] = await Promise.all([OrderModel.findOne({ _id: request.orderId, shopId }).session(session).lean(), ReturnItemModel.find({ shopId, returnRequestId: request._id }).session(session).lean()]);
        if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
        const shipmentId = new Types.ObjectId();
        await ShipmentModel.create([{ _id: shipmentId, shopId, orderId: order._id, customerId: request.customerId, direction: 'reverse', returnRequestId: request._id, fulfillmentType: input.fulfillmentType, carrierIdentifier: 'manual', courierName: input.courierName, awbNumber: input.awbNumber, pickupReference: input.pickupReference, deliveryAddress: order.deliveryAddress, items: items.map((item) => ({ orderLineId: item.orderLineId, productId: item.productId, variantId: item.variantId, name: item.name, sku: item.sku, quantity: item.quantity })) }], { session });
        request.reverseShipmentId = shipmentId; await transitionInSession(request, 'pickup_scheduled', actor, audit, session);
        await ShipmentTrackingEventModel.create([{ shopId, orderId: order._id, shipmentId, eventType: 'status', status: 'created', source: 'manual', dedupeKey: `reverse-created-${shipmentId}`, occurredAt: new Date(), publicMessage: 'Return pickup created', visibility: 'public', appliedToShipment: true, actorId: actor.subject, actorRole: actor.role }], { session });
      });
      return detail(shopId, returnId);
    } finally { await session.endSession(); }
  },
  async updateReverseShipment(shopId: string, returnId: string, status: string, note: string | undefined, actor: AuthPrincipal, audit: AuditContext) {
    const map: Record<string, string | undefined> = { pickup_scheduled: 'pickup_scheduled', pickup_failed: 'approved', in_transit: 'in_transit', delivered: 'received', rto_initiated: 'pickup_scheduled', rto_received: 'pickup_scheduled' };
    const target = map[status]; if (!target) throw new AppError(409, 'Invalid reverse shipment status', 'INVALID_REVERSE_TRANSITION');
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const request = await ReturnRequestModel.findOne({ _id: returnId, shopId }).session(session);
        if (!request?.reverseShipmentId) throw new AppError(404, 'Reverse shipment not found', 'REVERSE_SHIPMENT_NOT_FOUND');
        const shipment = await ShipmentModel.findOne({ _id: request.reverseShipmentId, shopId, direction: 'reverse' }).session(session);
        if (!shipment) throw new AppError(404, 'Reverse shipment not found', 'REVERSE_SHIPMENT_NOT_FOUND');
        const allowed: Record<string, string[]> = { created: ['pickup_failed', 'in_transit'], pickup_failed: ['in_transit'], in_transit: ['delivered', 'rto_initiated'], rto_initiated: ['rto_received'], rto_received: ['in_transit'] };
        const fromStatus = shipment.status;
        if (fromStatus === status) return;
        if (!allowed[fromStatus]?.includes(status)) throw new AppError(409, `Invalid reverse shipment transition: ${fromStatus} to ${status}`, 'INVALID_REVERSE_TRANSITION');
        shipment.status = status as typeof shipment.status; if (status === 'delivered') shipment.deliveredAt = new Date(); await shipment.save({ session });
        await ShipmentTrackingEventModel.create([{ shopId, orderId: request.orderId, shipmentId: shipment._id, eventType: 'status', status, source: 'manual', dedupeKey: `reverse-${fromStatus}-${status}-${shipment.id}`, occurredAt: new Date(), publicMessage: note ?? `Return shipment ${status.replaceAll('_', ' ')}`, visibility: 'public', appliedToShipment: true, actorId: actor.subject, actorRole: actor.role }], { session });
        if (request.status !== target) await transitionInSession(request, target, actor, audit, session, note);
      });
      return detail(shopId, returnId);
    } catch (error) { if (duplicateKey(error)) return detail(shopId, returnId); throw error; }
    finally { await session.endSession(); }
  },
  async inspect(shopId: string, returnId: string, input: InspectionInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const request = await ReturnRequestModel.findOne({ _id: returnId, shopId, status: { $in: ['received', 'inspection_pending'] } }).session(session);
        if (!request) throw new AppError(409, 'Return is not ready for inspection', 'RETURN_NOT_INSPECTABLE');
        const items = await ReturnItemModel.find({ shopId, returnRequestId: request._id }).session(session);
        if (input.items.length !== items.length) throw new AppError(409, 'Every return item must be inspected together', 'INCOMPLETE_RETURN_INSPECTION');
        for (const value of input.items) {
          const item = items.find((candidate) => candidate.id === value.returnItemId);
          if (!item || value.quantity !== item.quantity) throw new AppError(409, 'Inspection quantity must match the authorized return quantity', 'INSPECTION_QUANTITY_INVALID');
          if (value.disposition === 'restock' && value.condition !== 'resellable') throw new AppError(409, 'Only resellable items can be restocked', 'INVALID_RESTOCK_DISPOSITION');
          const update = value.disposition === 'restock' ? { $inc: { stockOnHand: value.quantity } } : value.disposition === 'damaged_stock' ? { $inc: { damagedStock: value.quantity } } : value.disposition === 'non_resellable' ? { $inc: { nonResellableStock: value.quantity } } : null;
          let balanceAfter = (await InventoryItemModel.findById(item.inventoryItemId).session(session).lean())?.stockOnHand ?? 0;
          if (update) { const inventory = await InventoryItemModel.findOneAndUpdate({ _id: item.inventoryItemId, shopId }, update, { new: true, session }); if (!inventory) throw new AppError(409, 'Inventory item not found', 'INVENTORY_NOT_FOUND'); balanceAfter = inventory.stockOnHand; }
          await ReturnInspectionEventModel.create([{ shopId, returnRequestId: request._id, returnItemId: item._id, condition: value.condition, disposition: value.disposition, quantity: value.quantity, notes: value.notes, evidence: value.evidence.map((entry) => ({ ...entry, addedBy: actor.subject })), actorId: actor.subject }], { session });
          item.condition = value.condition; item.disposition = value.disposition; item.restockedQuantity = value.disposition === 'restock' ? value.quantity : 0; await item.save({ session });
          if (update) await InventoryMovementModel.create([{ shopId, inventoryItemId: item.inventoryItemId, productId: item.productId, variantId: item.variantId, delta: value.disposition === 'restock' ? value.quantity : 0, reason: value.disposition === 'restock' ? 'return' : 'damage', bucket: value.disposition === 'restock' ? 'available' : value.disposition === 'damaged_stock' ? 'damaged' : 'non_resellable', quantity: value.quantity, actorId: actor.subject, balanceAfter, note: `Authorized return inspection ${request.id}` }], { session });
        }
        await transitionInSession(request, 'inspected', actor, audit, session);
      });
      return detail(shopId, returnId);
    } catch (error) { if (duplicateKey(error)) throw new AppError(409, 'Return items were already inspected', 'RETURN_ALREADY_INSPECTED'); throw error; }
    finally { await session.endSession(); }
  },
};
