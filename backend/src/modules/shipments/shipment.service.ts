import { createHash, timingSafeEqual } from 'node:crypto';
import mongoose, { Types, type ClientSession, type FilterQuery } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { ProviderTrackingEvent, ShippingProvider } from '../../integrations/shipping/shipping-provider.js';
import { shiprocketProvider } from '../../integrations/shipping/shiprocket.provider.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CustomerModel } from '../customers/customer.model.js';
import { OrderModel, OrderStatusHistoryModel } from '../orders/order.model.js';
import {
  CarrierWebhookEventModel, ShipmentModel, ShipmentTrackingEventModel, ShopFulfillmentSettingsModel,
  type Shipment,
} from './shipment.model.js';
import type {
  CarrierActionInput, CreateShipmentInput, FulfillmentSettingsInput, ShipmentListInput, ShipmentStatusInput, TrackingEventInput,
} from './shipment.validation.js';

type ShipmentStatus = Shipment['status'];
const completeStatuses = new Set<ShipmentStatus>(['delivered', 'picked_up']);
const transitStatuses = new Set<ShipmentStatus>(['dispatched', 'in_transit', 'delivery_failed', 'delivered', 'rto_initiated', 'rto_received', 'picked_up']);
const transitions: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  created: ['packed', 'ready_for_pickup'],
  packed: ['dispatched'],
  dispatched: ['in_transit', 'delivery_failed', 'delivered'],
  in_transit: ['delivery_failed', 'delivered', 'rto_initiated'],
  delivery_failed: ['in_transit', 'rto_initiated'],
  delivered: [], rto_initiated: ['rto_received'], rto_received: [],
  ready_for_pickup: ['picked_up'], picked_up: [],
  pickup_failed: [],
};

function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}
function digest(value: string | Buffer): string { return createHash('sha256').update(value).digest('hex'); }
function retryDate(attempts: number): Date {
  return new Date(Date.now() + Math.min(env.SHIPMENT_RECONCILIATION_STALE_MINUTES * 60_000 * 2 ** Math.max(0, attempts - 1), 24 * 60 * 60_000));
}
function publicShipment(shipment: Record<string, unknown>) {
  return {
    id: String(shipment._id), orderId: String(shipment.orderId), fulfillmentType: shipment.fulfillmentType,
    status: shipment.status, courierName: shipment.courierName, awbNumber: shipment.awbNumber,
    items: shipment.items, createdAt: shipment.createdAt, updatedAt: shipment.updatedAt,
    deliveredAt: shipment.deliveredAt, readyForPickupAt: shipment.readyForPickupAt, pickupCompletedAt: shipment.pickupCompletedAt,
  };
}

async function aggregateOrder(orderId: string, shopId: string, session: ClientSession): Promise<void> {
  const order = await OrderModel.findOne({ _id: orderId, shopId }).session(session);
  if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
  const shipments = await ShipmentModel.find({ shopId, orderId, direction: { $ne: 'reverse' } }).session(session).lean();
  const completed = new Map<string, number>();
  for (const shipment of shipments) {
    if (!completeStatuses.has(shipment.status)) continue;
    for (const item of shipment.items) completed.set(String(item.orderLineId), (completed.get(String(item.orderLineId)) ?? 0) + item.quantity);
  }
  const allComplete = order.lines.every((line) => (completed.get(String(line._id)) ?? 0) >= line.quantity);
  const anyTransit = shipments.some((shipment) => transitStatuses.has(shipment.status));
  const target = allComplete ? 'delivered' : anyTransit ? 'shipped' : shipments.length ? 'processing' : order.status;
  if (!['processing', 'shipped', 'delivered'].includes(target) || order.status === target || ['cancelled', 'expired'].includes(order.status)) return;
  const fromStatus = order.status;
  order.status = target as 'processing' | 'shipped' | 'delivered';
  order.fulfillmentStatus = target as 'processing' | 'shipped' | 'delivered';
  await order.save({ session });
  await OrderStatusHistoryModel.create([{
    shopId, orderId, fromStatus, toStatus: target, actorRole: 'system', note: 'Shipment aggregation updated fulfillment state',
  }], { session });
}

function setShipmentTimestamp(shipment: InstanceType<typeof ShipmentModel>, status: ShipmentStatus, occurredAt: Date): void {
  if (status === 'packed') shipment.packedAt = occurredAt;
  if (status === 'dispatched') shipment.dispatchedAt = occurredAt;
  if (status === 'delivered') shipment.deliveredAt = occurredAt;
  if (status === 'ready_for_pickup') shipment.readyForPickupAt = occurredAt;
  if (status === 'picked_up') shipment.pickupCompletedAt = occurredAt;
  if (status === 'rto_initiated') shipment.rtoInitiatedAt = occurredAt;
  if (status === 'rto_received') shipment.rtoReceivedAt = occurredAt;
}

async function createTrackingEvent(input: {
  shipment: InstanceType<typeof ShipmentModel>;
  status?: ShipmentStatus;
  eventType?: 'status' | 'note';
  source: 'manual' | 'shiprocket_webhook' | 'shiprocket_reconciliation' | 'system';
  dedupeKey: string;
  occurredAt: Date;
  location?: string;
  publicMessage?: string;
  internalNote?: string;
  carrierEventReference?: string;
  visibility?: 'public' | 'internal';
  appliedToShipment: boolean;
  actor?: AuthPrincipal;
  session: ClientSession;
}): Promise<boolean> {
  const result = await ShipmentTrackingEventModel.updateOne({ shipmentId: input.shipment._id, dedupeKey: input.dedupeKey }, { $setOnInsert: {
    shopId: input.shipment.shopId, orderId: input.shipment.orderId, shipmentId: input.shipment._id,
    eventType: input.eventType ?? 'status', status: input.status, source: input.source, dedupeKey: input.dedupeKey,
    occurredAt: input.occurredAt, location: input.location, publicMessage: input.publicMessage,
    internalNote: input.internalNote, carrierEventReference: input.carrierEventReference,
    visibility: input.visibility ?? 'public', appliedToShipment: input.appliedToShipment,
    actorId: input.actor?.subject, actorRole: input.actor?.role,
  } }, { upsert: true, session: input.session });
  return result.upsertedCount === 1;
}

function carrierStatus(statusId: number | undefined, label: string): ShipmentStatus | undefined {
  if (statusId === 10 || /rto.*delivered|rto.*received/i.test(label)) return 'rto_received';
  if ([9, 40, 41, 46].includes(statusId ?? -1) || /rto.*initiated|rto.*in.transit/i.test(label)) return 'rto_initiated';
  if (statusId === 7 || /delivered/i.test(label)) return 'delivered';
  if ([13, 20, 21].includes(statusId ?? -1) || /undelivered|exception|failed/i.test(label)) return 'delivery_failed';
  if ([6, 17, 18, 19, 38, 42].includes(statusId ?? -1) || /shipped|in.transit|out.for.delivery|picked.up/i.test(label)) return 'in_transit';
  return undefined;
}

function canApplyCarrierStatus(current: ShipmentStatus, target: ShipmentStatus): boolean {
  if (current === target) return true;
  if (['delivered', 'rto_received', 'picked_up'].includes(current)) return false;
  if (target === 'delivered') return !['rto_initiated'].includes(current);
  if (target === 'rto_initiated') return current !== 'ready_for_pickup';
  if (target === 'rto_received') return ['rto_initiated', 'delivery_failed', 'in_transit'].includes(current);
  if (target === 'delivery_failed') return !['rto_initiated', 'ready_for_pickup'].includes(current);
  if (target === 'in_transit') return !['rto_initiated', 'ready_for_pickup'].includes(current);
  return transitions[current].includes(target);
}

async function applyExternalEvent(shipmentId: string, event: ProviderTrackingEvent & { statusId?: number }, source: 'shiprocket_webhook' | 'shiprocket_reconciliation'): Promise<'applied' | 'recorded' | 'duplicate'> {
  const session = await mongoose.startSession();
  try {
    let outcome: 'applied' | 'recorded' | 'duplicate' = 'recorded';
    await session.withTransaction(async () => {
      const shipment = await ShipmentModel.findById(shipmentId).session(session);
      if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
      const mapped = carrierStatus(event.statusId, event.status);
      const newer = !shipment.lastTrackingEventAt || event.occurredAt >= shipment.lastTrackingEventAt;
      const canApply = Boolean(mapped && newer && canApplyCarrierStatus(shipment.status, mapped));
      const inserted = await createTrackingEvent({
          shipment, ...(mapped ? { status: mapped } : {}), source, dedupeKey: event.reference, occurredAt: event.occurredAt,
          ...(event.location ? { location: event.location } : {}), publicMessage: event.message ?? event.status,
          carrierEventReference: event.reference, appliedToShipment: canApply, session,
        });
      if (!inserted) { outcome = 'duplicate'; return; }
      if (canApply && mapped) {
        shipment.status = mapped;
        shipment.lastTrackingEventAt = event.occurredAt;
        setShipmentTimestamp(shipment, mapped, event.occurredAt);
        await shipment.save({ session });
        await aggregateOrder(String(shipment.orderId), String(shipment.shopId), session);
        outcome = 'applied';
      }
    });
    return outcome;
  } catch (error) {
    if (duplicateKey(error)) return 'duplicate';
    throw error;
  } finally { await session.endSession(); }
}

async function processWebhookRecord(eventId: string): Promise<void> {
  const event = await CarrierWebhookEventModel.findById(eventId);
  if (!event || event.status === 'processed' || event.status === 'dead') return;
  try {
    const shipment = await ShipmentModel.findOne({ carrierIdentifier: 'shiprocket', awbNumber: event.awbNumber }).lean();
    if (!shipment) throw new AppError(404, 'No shipment maps to this AWB', 'CARRIER_MAPPING_NOT_FOUND');
    await applyExternalEvent(String(shipment._id), {
      reference: event.eventKey, status: event.providerStatus ?? 'UNKNOWN',
      ...(event.providerStatusId == null ? {} : { statusId: event.providerStatusId }),
      occurredAt: event.occurredAt, ...(event.location ? { location: event.location } : {}), message: event.providerStatus ?? 'Carrier update',
    }, 'shiprocket_webhook');
    event.status = 'processed'; event.processedAt = new Date(); event.failureCode = null; event.failureMessage = null;
  } catch (error) {
    event.attempts += 1;
    event.status = event.attempts >= 8 ? 'dead' : 'failed';
    event.nextAttemptAt = retryDate(event.attempts);
    event.failureCode = error instanceof AppError ? error.code : 'CARRIER_WEBHOOK_PROCESSING_FAILED';
    event.failureMessage = error instanceof Error ? error.message.slice(0, 500) : 'Carrier webhook processing failed';
  }
  await event.save();
}

export function verifyShiprocketWebhookToken(received: string | undefined): void {
  if (!env.SHIPROCKET_WEBHOOK_TOKEN) throw new AppError(503, 'Shiprocket webhook is not configured', 'CARRIER_WEBHOOK_DISABLED');
  if (!received) throw new AppError(401, 'Shiprocket webhook token is required', 'INVALID_WEBHOOK_SIGNATURE');
  const expected = Buffer.from(env.SHIPROCKET_WEBHOOK_TOKEN);
  const actual = Buffer.from(received);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new AppError(401, 'Invalid Shiprocket webhook token', 'INVALID_WEBHOOK_SIGNATURE');
}

export async function receiveShiprocketWebhook(rawBody: Buffer, payload: unknown): Promise<'processed' | 'duplicate' | 'accepted'> {
  const root = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : {};
  const awbNumber = String(root.awb ?? '');
  if (!awbNumber) throw new AppError(400, 'Shiprocket webhook omitted AWB', 'INVALID_WEBHOOK_PAYLOAD');
  const providerStatus = String(root.shipment_status ?? root.current_status ?? 'UNKNOWN');
  const statusIdValue = Number(root.shipment_status_id ?? root.current_status_id);
  const occurredAt = typeof root.event_time === 'string' && !Number.isNaN(new Date(root.event_time).valueOf()) ? new Date(root.event_time) : new Date();
  const eventKey = digest(rawBody);
  let record;
  try {
    record = await CarrierWebhookEventModel.create({
      provider: 'shiprocket', eventKey, rawHash: digest(rawBody), awbNumber, providerStatus,
      ...(Number.isFinite(statusIdValue) ? { providerStatusId: statusIdValue } : {}), occurredAt,
      ...(typeof root.location === 'string' ? { location: root.location } : {}), status: 'pending', nextAttemptAt: new Date(),
    });
  } catch (error) {
    if (duplicateKey(error)) return 'duplicate';
    throw error;
  }
  await processWebhookRecord(record.id);
  const processed = await CarrierWebhookEventModel.findById(record._id).lean();
  return processed?.status === 'processed' ? 'processed' : 'accepted';
}

async function settingsFor(shopId: string) {
  const settings = await ShopFulfillmentSettingsModel.findOne({ shopId });
  return settings ?? new ShopFulfillmentSettingsModel({ shopId });
}

export function createShipmentService(provider: ShippingProvider = shiprocketProvider) {
  return {
    async settings(shopId: string) { return settingsFor(shopId); },
    async updateSettings(shopId: string, input: FulfillmentSettingsInput, actor: AuthPrincipal, audit: AuditContext) {
      const settings = await settingsFor(shopId); settings.set(input); await settings.save();
      await recordAuditEvent({ ...audit, actor, shopId, action: 'fulfillment.settings_updated', targetType: 'shop_fulfillment_settings', targetId: settings.id });
      return settings;
    },

    async create(shopId: string, input: CreateShipmentInput, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        let result: InstanceType<typeof ShipmentModel> | undefined;
        await session.withTransaction(async () => {
          const order = await OrderModel.findOne({ _id: input.orderId, shopId }).session(session);
          if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
          if (order.paymentStatus !== 'paid' || !['confirmed', 'processing', 'shipped'].includes(order.status)) {
            throw new AppError(409, 'Only paid confirmed orders can be fulfilled', 'ORDER_NOT_FULFILLABLE');
          }
          const pickupOrder = order.shippingSnapshot?.method === 'store_pickup';
          if ((input.fulfillmentType === 'store_pickup') !== pickupOrder) throw new AppError(409, 'Fulfillment type does not match checkout', 'FULFILLMENT_METHOD_MISMATCH');
          const existing = await ShipmentModel.find({ shopId, orderId: order._id, direction: { $ne: 'reverse' } }).session(session).lean();
          const allocated = new Map<string, number>();
          for (const shipment of existing) for (const item of shipment.items) allocated.set(String(item.orderLineId), (allocated.get(String(item.orderLineId)) ?? 0) + item.quantity);
          const items = input.items.map((requested) => {
            const line = order.lines.id(requested.orderLineId);
            if (!line) throw new AppError(400, 'Shipment item does not belong to the order', 'ORDER_LINE_NOT_FOUND');
            if ((allocated.get(requested.orderLineId) ?? 0) + requested.quantity > line.quantity) throw new AppError(409, 'Shipment quantity exceeds the remaining fulfillable quantity', 'SHIPMENT_QUANTITY_EXCEEDED');
            return { orderLineId: line._id, productId: line.productId, variantId: line.variantId, name: line.name, sku: line.sku, quantity: requested.quantity };
          });
          order.fulfillmentRevision = (order.fulfillmentRevision ?? 0) + 1;
          const fromStatus = order.status;
          if (order.status === 'confirmed') { order.status = 'processing'; order.fulfillmentStatus = 'processing'; }
          await order.save({ session });
          if (fromStatus !== order.status) await OrderStatusHistoryModel.create([{ shopId, orderId: order._id, fromStatus, toStatus: order.status, actorId: actor.subject, actorRole: actor.role, note: 'Shipment created' }], { session });
          const created = await ShipmentModel.create([{
            shopId, orderId: order._id, customerId: order.customerId, fulfillmentType: input.fulfillmentType,
            carrierIdentifier: input.fulfillmentType === 'shiprocket' ? 'shiprocket' : input.fulfillmentType === 'store_pickup' ? 'store_pickup' : 'manual',
            courierName: input.courierName, awbNumber: input.awbNumber, deliveryAddress: order.deliveryAddress,
            package: input.package, items, courierChargePaise: input.courierChargePaise,
            nextReconciliationAt: input.fulfillmentType === 'shiprocket' ? new Date() : undefined,
          }], { session });
          result = created[0]!;
          await createTrackingEvent({ shipment: result, status: 'created', source: 'system', dedupeKey: 'system:created', occurredAt: result.createdAt, publicMessage: 'Shipment created', appliedToShipment: true, actor, session });
          await recordAuditEvent({ ...audit, actor, shopId, action: 'shipment.created', targetType: 'shipment', targetId: result.id, metadata: { fulfillmentType: input.fulfillmentType } }, session);
        });
        return result!;
      } catch (error) {
        if (duplicateKey(error)) throw new AppError(409, 'Shipment provider reference already exists', 'SHIPMENT_REFERENCE_CONFLICT');
        throw error;
      } finally { await session.endSession(); }
    },

    async list(shopId: string, query: ShipmentListInput) {
      const filter: FilterQuery<Shipment> = { shopId, ...(query.orderId ? { orderId: query.orderId } : {}), ...(query.status ? { status: query.status } : {}), ...(query.cursor ? { _id: { $lt: query.cursor } } : {}) };
      const items = await ShipmentModel.find(filter).sort({ _id: -1 }).limit(query.limit).lean();
      return { items, nextCursor: items.length === query.limit ? String(items.at(-1)!._id) : null };
    },
    async detail(shopId: string, shipmentId: string) {
      const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId }).lean();
      if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
      const timeline = await ShipmentTrackingEventModel.find({ shopId, shipmentId }).select('+internalNote').sort({ occurredAt: 1, _id: 1 }).lean();
      return { ...shipment, timeline };
    },

    async transition(shopId: string, shipmentId: string, input: ShipmentStatusInput, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        let result: InstanceType<typeof ShipmentModel> | undefined;
        await session.withTransaction(async () => {
          const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId }).session(session);
          if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
          if (shipment.status === input.status) { result = shipment; return; }
          if (!transitions[shipment.status].includes(input.status)) throw new AppError(409, 'Invalid shipment status transition', 'INVALID_SHIPMENT_TRANSITION');
          if (shipment.fulfillmentType === 'store_pickup' && !['ready_for_pickup', 'picked_up'].includes(input.status)) throw new AppError(409, 'Invalid store-pickup transition', 'INVALID_SHIPMENT_TRANSITION');
          if (shipment.fulfillmentType !== 'store_pickup' && ['ready_for_pickup', 'picked_up'].includes(input.status)) throw new AppError(409, 'Pickup status is not valid for delivery', 'INVALID_SHIPMENT_TRANSITION');
          const occurredAt = input.occurredAt ?? new Date();
          shipment.status = input.status; shipment.lastTrackingEventAt = occurredAt;
          setShipmentTimestamp(shipment, input.status, occurredAt); await shipment.save({ session });
          await createTrackingEvent({ shipment, status: input.status, source: 'manual', dedupeKey: `manual:${input.status}`, occurredAt, ...(input.location ? { location: input.location } : {}), publicMessage: input.publicMessage ?? input.status.replaceAll('_', ' '), appliedToShipment: true, actor, session });
          await aggregateOrder(String(shipment.orderId), shopId, session);
          await recordAuditEvent({ ...audit, actor, shopId, action: `shipment.${input.status}`, targetType: 'shipment', targetId: shipmentId }, session);
          result = shipment;
        });
        return result!;
      } finally { await session.endSession(); }
    },

    async addTracking(shopId: string, shipmentId: string, input: TrackingEventInput, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        let applied = false;
        await session.withTransaction(async () => {
          const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId }).session(session);
          if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
          const dedupeKey = input.carrierEventReference ?? digest(`${input.status}:${input.occurredAt.toISOString()}:${input.location ?? ''}:${input.publicMessage ?? ''}`);
          const newer = !shipment.lastTrackingEventAt || input.occurredAt >= shipment.lastTrackingEventAt;
          if (newer && shipment.status !== input.status && !transitions[shipment.status].includes(input.status)) throw new AppError(409, 'Invalid shipment status transition', 'INVALID_SHIPMENT_TRANSITION');
          applied = newer;
          const inserted = await createTrackingEvent({ shipment, status: input.status, source: 'manual', dedupeKey, occurredAt: input.occurredAt, ...(input.location ? { location: input.location } : {}), publicMessage: input.publicMessage ?? input.status.replaceAll('_', ' '), ...(input.carrierEventReference ? { carrierEventReference: input.carrierEventReference } : {}), appliedToShipment: applied, actor, session });
          if (!inserted) { applied = false; return; }
          if (applied) {
            shipment.status = input.status; shipment.lastTrackingEventAt = input.occurredAt; setShipmentTimestamp(shipment, input.status, input.occurredAt);
            await shipment.save({ session }); await aggregateOrder(String(shipment.orderId), shopId, session);
          }
          await recordAuditEvent({ ...audit, actor, shopId, action: 'shipment.tracking_event_added', targetType: 'shipment', targetId: shipmentId }, session);
        });
        return { applied };
      } catch (error) {
        if (duplicateKey(error)) return { applied: false };
        throw error;
      } finally { await session.endSession(); }
    },

    async addNote(shopId: string, shipmentId: string, note: string, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId }).session(session);
          if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
          await createTrackingEvent({ shipment, eventType: 'note', source: 'manual', dedupeKey: `note:${new Types.ObjectId()}`, occurredAt: new Date(), internalNote: note, visibility: 'internal', appliedToShipment: false, actor, session });
          await recordAuditEvent({ ...audit, actor, shopId, action: 'shipment.note_added', targetType: 'shipment', targetId: shipmentId }, session);
        });
      } finally { await session.endSession(); }
    },

    async customerOrderShipments(shopId: string, customerId: string, orderId: string) {
      if (!await OrderModel.exists({ _id: orderId, shopId, customerId })) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
      const shipments = await ShipmentModel.find({ shopId, customerId, orderId, direction: { $ne: 'reverse' } }).sort({ createdAt: 1 }).lean();
      return shipments.map((shipment) => publicShipment(shipment as unknown as Record<string, unknown>));
    },
    async customerTracking(shopId: string, customerId: string, shipmentId: string) {
      const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId, customerId }).lean();
      if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
      const events = await ShipmentTrackingEventModel.find({ shopId, shipmentId, visibility: 'public' }).sort({ occurredAt: 1, _id: 1 }).lean();
      return { shipment: publicShipment(shipment as unknown as Record<string, unknown>), events: events.map((event) => ({ status: event.status, occurredAt: event.occurredAt, location: event.location, message: event.publicMessage })) };
    },

    async carrierAction(shopId: string, shipmentId: string, input: CarrierActionInput, actor: AuthPrincipal, audit: AuditContext) {
      const shipment = await ShipmentModel.findOne({ _id: shipmentId, shopId });
      if (!shipment) throw new AppError(404, 'Shipment not found', 'SHIPMENT_NOT_FOUND');
      if (shipment.fulfillmentType !== 'shiprocket') throw new AppError(409, 'Carrier actions require a Shiprocket shipment', 'INVALID_FULFILLMENT_PROVIDER');
      const settings = await settingsFor(shopId);
      if (!settings.shiprocketEnabled || provider.mode === 'disabled') throw new AppError(503, 'Shiprocket is disabled', 'CARRIER_PROVIDER_DISABLED');
      const accountReference = settings.accountReference;
      if (!accountReference) throw new AppError(409, 'Shiprocket account reference is missing', 'CARRIER_CONFIGURATION_INCOMPLETE');
      const chargeable = ['create_provider_order', 'assign_awb', 'schedule_pickup'].includes(input.action);
      if (provider.mode === 'live' && chargeable && (env.SHIPROCKET_LIVE_OPERATIONS_ENABLED !== 'true' || input.confirmLiveOperation !== true)) {
        throw new AppError(409, 'Explicit live carrier authorization is required', 'LIVE_CARRIER_AUTHORIZATION_REQUIRED');
      }
      const order = await OrderModel.findOne({ _id: shipment.orderId, shopId }).lean();
      if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
      let result: unknown;
      if (input.action === 'check_serviceability') {
        if (!settings.pickupPincode || !shipment.package) throw new AppError(409, 'Pickup and package configuration is incomplete', 'CARRIER_CONFIGURATION_INCOMPLETE');
        const value = shipment.items.reduce((sum, item) => {
          const line = order.lines.find((candidate) => String(candidate._id) === String(item.orderLineId)); return sum + (line?.unitPricePaise ?? 0) * item.quantity;
        }, 0);
        result = await provider.checkServiceability({ pickupPincode: settings.pickupPincode, deliveryPincode: shipment.deliveryAddress.postalCode, weightGrams: shipment.package.weightGrams, declaredValuePaise: value });
      } else if (input.action === 'create_provider_order') {
        if (shipment.providerShipmentId) throw new AppError(409, 'Provider shipment already exists', 'CARRIER_ACTION_ALREADY_COMPLETED');
        if (!settings.pickupLocationName || !shipment.package) throw new AppError(409, 'Pickup and package configuration is incomplete', 'CARRIER_CONFIGURATION_INCOMPLETE');
        const customer = await CustomerModel.findOne({ _id: shipment.customerId, shopId }).lean();
        if (!customer) throw new AppError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
        const items = shipment.items.map((item) => {
          const line = order.lines.find((candidate) => String(candidate._id) === String(item.orderLineId));
          if (!line) throw new AppError(409, 'Shipment item no longer maps to the order', 'CARRIER_MAPPING_INVALID');
          return { name: item.name, sku: item.sku ?? String(item.productId), quantity: item.quantity, unitPricePaise: line.unitPricePaise };
        });
        const created = await provider.createShipment({
          reference: `estore-${shipment.id}`, orderDate: order.createdAt, pickupLocation: settings.pickupLocationName,
          customer: { name: shipment.deliveryAddress.recipientName, email: customer.emailNormalized, phone: shipment.deliveryAddress.phone },
          address: { line1: shipment.deliveryAddress.line1, ...(shipment.deliveryAddress.line2 ? { line2: shipment.deliveryAddress.line2 } : {}), city: shipment.deliveryAddress.city, state: shipment.deliveryAddress.state, pincode: shipment.deliveryAddress.postalCode },
          items, subtotalPaise: items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0), package: shipment.package,
        });
        if (!created.providerOrderId || !created.providerShipmentId) throw new AppError(502, 'Carrier response omitted provider identifiers', 'CARRIER_MAPPING_INVALID');
        shipment.providerAccountReference = accountReference;
        shipment.providerOrderId = created.providerOrderId; shipment.providerShipmentId = created.providerShipmentId; shipment.nextReconciliationAt = new Date(); await shipment.save(); result = created;
      } else if (input.action === 'assign_awb') {
        if (!shipment.providerShipmentId) throw new AppError(409, 'Create the provider order first', 'CARRIER_ACTION_PREREQUISITE');
        if (shipment.awbNumber) throw new AppError(409, 'AWB is already assigned', 'CARRIER_ACTION_ALREADY_COMPLETED');
        const assigned = await provider.assignAwb(shipment.providerShipmentId, input.courierId);
        if (!assigned.awbNumber) throw new AppError(502, 'Carrier response omitted the AWB', 'CARRIER_MAPPING_INVALID');
        shipment.awbNumber = assigned.awbNumber; if (assigned.courierName) shipment.courierName = assigned.courierName; await shipment.save(); result = assigned;
      } else if (input.action === 'schedule_pickup') {
        if (!shipment.providerShipmentId || !shipment.awbNumber) throw new AppError(409, 'AWB assignment is required before pickup', 'CARRIER_ACTION_PREREQUISITE');
        if (shipment.pickupReference) throw new AppError(409, 'Pickup is already scheduled', 'CARRIER_ACTION_ALREADY_COMPLETED');
        const pickup = await provider.schedulePickup(shipment.providerShipmentId); shipment.pickupReference = pickup.pickupReference ?? 'scheduled'; await shipment.save(); result = pickup;
      } else {
        if (!shipment.awbNumber) throw new AppError(409, 'AWB is required for tracking', 'CARRIER_ACTION_PREREQUISITE');
        const events = await provider.track(shipment.awbNumber);
        for (const event of events) await applyExternalEvent(shipment.id, event, 'shiprocket_reconciliation');
        shipment.nextReconciliationAt = new Date(Date.now() + env.SHIPMENT_RECONCILIATION_STALE_MINUTES * 60_000); await shipment.save(); result = { processed: events.length };
      }
      await recordAuditEvent({ ...audit, actor, shopId, action: `shipment.carrier_${input.action}`, targetType: 'shipment', targetId: shipmentId });
      return result;
    },
  };
}

export const shipmentService = createShipmentService();

export async function processShipmentReconciliationBatch(limit = 100, provider: ShippingProvider = shiprocketProvider): Promise<{ shipments: number; webhooks: number }> {
  let shipments = 0;
  let webhooks = 0;
  if (provider.mode !== 'disabled') {
    const stale = await ShipmentModel.find({ fulfillmentType: 'shiprocket', awbNumber: { $type: 'string' }, 'retry.status': 'active', nextReconciliationAt: { $lte: new Date() }, status: { $nin: ['delivered', 'rto_received'] } }).sort({ nextReconciliationAt: 1, _id: 1 }).limit(limit);
    for (const shipment of stale) {
      try {
        const events = await provider.track(shipment.awbNumber!);
        for (const event of events) await applyExternalEvent(shipment.id, event, 'shiprocket_reconciliation');
        await ShipmentModel.updateOne({ _id: shipment._id }, { $set: {
          'retry.attempts': 0, 'retry.status': 'active', 'retry.lastFailureCode': null, 'retry.lastFailureMessage': null,
          nextReconciliationAt: new Date(Date.now() + env.SHIPMENT_RECONCILIATION_STALE_MINUTES * 60_000),
        } });
        shipments += 1;
      } catch (error) {
        const attempts = shipment.retry.attempts + 1;
        await ShipmentModel.updateOne({ _id: shipment._id }, { $set: {
          'retry.attempts': attempts, 'retry.lastAttemptAt': new Date(), 'retry.status': attempts >= 8 ? 'dead' : 'active',
          'retry.lastFailureCode': error instanceof AppError ? error.code : 'CARRIER_RECONCILIATION_FAILED',
          'retry.lastFailureMessage': error instanceof Error ? error.message.slice(0, 500) : 'Carrier reconciliation failed',
          nextReconciliationAt: retryDate(attempts),
        } });
      }
    }
  }
  const pending = await CarrierWebhookEventModel.find({ status: { $in: ['pending', 'failed'] }, nextAttemptAt: { $lte: new Date() } }).sort({ nextAttemptAt: 1, _id: 1 }).limit(limit).lean();
  for (const event of pending) { await processWebhookRecord(String(event._id)); webhooks += 1; }
  return { shipments, webhooks };
}
