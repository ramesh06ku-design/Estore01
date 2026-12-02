import { createHash, randomBytes } from 'node:crypto';
import mongoose, { Types, type ClientSession, type FilterQuery } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CartModel } from '../carts/cart.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../inventory/inventory.model.js';
import { ProductModel, ProductVariantModel } from '../products/product.model.js';
import { calculateShippingQuote } from '../shipping/shipping.service.js';
import { ShipmentModel } from '../shipments/shipment.model.js';
import {
  IdempotencyRecordModel, OrderModel, OrderReservationModel, OrderStatusHistoryModel,
  type Order,
} from './order.model.js';
import type { CheckoutInput, OrderListInput } from './order.validation.js';

function hashRequest(input: CheckoutInput): string {
  return createHash('sha256').update(JSON.stringify({ ...input, shippingMethod: input.shippingMethod ?? 'delivery' })).digest('hex');
}
function orderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `${date}-${randomBytes(6).toString('hex').toUpperCase()}`;
}
function safeAdd(...values: number[]): number {
  const result = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new AppError(409, 'Order total is outside supported range', 'INVALID_ORDER_TOTAL');
  return result;
}
function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}
async function existingIdempotentOrder(shopId: string, customerId: string, key: string, requestHash: string) {
  const record = await IdempotencyRecordModel.findOne({ shopId, customerId, key }).lean();
  if (!record) return null;
  if (record.requestHash !== requestHash) throw new AppError(409, 'Idempotency key was used with a different payload', 'IDEMPOTENCY_KEY_CONFLICT');
  if (!record.orderId) throw new AppError(409, 'Checkout request is still being processed', 'IDEMPOTENCY_IN_PROGRESS');
  return OrderModel.findOne({ _id: record.orderId, shopId, customerId });
}

async function releaseReservations(order: InstanceType<typeof OrderModel>, target: 'cancelled' | 'expired', actor: AuthPrincipal | undefined, audit: AuditContext, session: ClientSession, note?: string) {
  const releasableStatuses = target === 'cancelled' ? ['active', 'finalized'] : ['active'];
  const reservations = await OrderReservationModel.find({ shopId: order.shopId, orderId: order._id, status: { $in: releasableStatuses } }).session(session);
  for (const reservation of reservations) {
    const previousStatus = reservation.status;
    const claimed = await OrderReservationModel.findOneAndUpdate(
      { _id: reservation._id, status: previousStatus },
      { $set: { status: 'released', releasedAt: new Date() } },
      { new: true, session },
    );
    if (!claimed) continue;
    const inventory = previousStatus === 'active'
      ? await InventoryItemModel.updateOne(
        { _id: reservation.inventoryItemId, shopId: order.shopId, reservedStock: { $gte: reservation.quantity } },
        { $inc: { reservedStock: -reservation.quantity } }, { session },
      )
      : await InventoryItemModel.updateOne(
        { _id: reservation.inventoryItemId, shopId: order.shopId },
        { $inc: { stockOnHand: reservation.quantity } }, { session },
      );
    if (!inventory.modifiedCount) throw new AppError(409, 'Inventory reservation is inconsistent', 'RESERVATION_INCONSISTENT');
    if (previousStatus === 'finalized') {
      const item = await InventoryItemModel.findById(reservation.inventoryItemId).session(session);
      await InventoryMovementModel.create([{
        shopId: order.shopId, inventoryItemId: reservation.inventoryItemId, productId: reservation.productId,
        variantId: reservation.variantId, delta: reservation.quantity, reason: 'return',
        actorId: actor?.subject ?? order.customerId, balanceAfter: item!.stockOnHand,
        note: 'Order cancelled after stock finalization',
      }], { session });
    }
  }
  const fromStatus = order.status;
  order.status = target;
  order.fulfillmentStatus = 'cancelled';
  if (target === 'cancelled') order.cancelledAt = new Date(); else order.expiredAt = new Date();
  await order.save({ session });
  await OrderStatusHistoryModel.create([{
    shopId: order.shopId, orderId: order._id, fromStatus, toStatus: target,
    actorId: actor?.subject, actorRole: actor?.role ?? 'system', note,
  }], { session });
  await recordAuditEvent({ ...audit, actor, shopId: String(order.shopId), action: `order.${target}`, targetType: 'order', targetId: order.id }, session);
}

export const orderService = {
  async place(shopId: string, customerId: string, key: string, input: CheckoutInput, actor: AuthPrincipal, audit: AuditContext) {
    const requestHash = hashRequest(input);
    const prior = await existingIdempotentOrder(shopId, customerId, key, requestHash);
    if (prior) return prior;
    const session = await mongoose.startSession();
    try {
      let order: InstanceType<typeof OrderModel> | undefined;
      await session.withTransaction(async () => {
        const orderId = new Types.ObjectId();
        await IdempotencyRecordModel.create([{
          shopId, customerId, key, requestHash,
          expiresAt: new Date(Date.now() + env.IDEMPOTENCY_TTL_HOURS * 3_600_000),
        }], { session });
        const cart = await CartModel.findOne({ shopId, customerId }).session(session);
        if (!cart?.lines.length) throw new AppError(409, 'Cart is empty', 'CART_EMPTY');
        const reservationExpiresAt = new Date(Date.now() + env.RESERVATION_TTL_MINUTES * 60_000);
        const snapshots: Array<Record<string, unknown>> = [];
        for (const line of cart.lines) {
          const product = await ProductModel.findOne({ _id: line.productId, shopId, status: 'published' }).session(session).lean();
          if (!product) throw new AppError(409, 'A cart product is no longer available', 'PRODUCT_NOT_AVAILABLE');
          const variant = line.variantId
            ? await ProductVariantModel.findOne({ _id: line.variantId, productId: product._id, shopId, status: 'active' }).session(session).lean()
            : null;
          if (line.variantId && !variant) throw new AppError(409, 'A cart variant is no longer available', 'VARIANT_NOT_AVAILABLE');
          const inventory = await InventoryItemModel.findOneAndUpdate(
            {
              shopId, productId: product._id,
              ...(variant ? { variantId: variant._id } : { variantId: { $exists: false } }),
              $expr: { $gte: [{ $subtract: ['$stockOnHand', '$reservedStock'] }, line.quantity] },
            },
            { $inc: { reservedStock: line.quantity } },
            { new: true, session },
          );
          if (!inventory) throw new AppError(409, 'Insufficient available stock', 'INSUFFICIENT_STOCK');
          const unitPricePaise = variant?.pricePaise ?? product.basePricePaise;
          const lineTotalPaise = safeAdd(unitPricePaise * line.quantity);
          snapshots.push({
            productId: product._id, variantId: variant?._id, inventoryItemId: inventory._id,
            name: product.name, sku: variant?.sku ?? product.sku,
            optionValues: variant?.optionValues ?? {}, quantity: line.quantity,
            unitPricePaise, lineTotalPaise, taxMetadata: {},
          });
          await OrderReservationModel.create([{
            shopId, customerId, orderId, inventoryItemId: inventory._id, productId: product._id,
            variantId: variant?._id, quantity: line.quantity, expiresAt: reservationExpiresAt,
          }], { session });
        }
        const subtotalPaise = safeAdd(...snapshots.map((line) => Number(line.lineTotalPaise)));
        const shippingQuote = await calculateShippingQuote(shopId, subtotalPaise, input.deliveryAddress.postalCode, session);
        const selectedMethod = input.shippingMethod ?? 'delivery';
        const selectedShipping = shippingQuote.methods.find((method) => method.method === selectedMethod);
        if (!selectedShipping) {
          if (shippingQuote.unserviceableReason) {
            throw new AppError(409, shippingQuote.unserviceableReason.message, shippingQuote.unserviceableReason.code, shippingQuote.unserviceableReason);
          }
          throw new AppError(409, 'The selected shipping method is not available', 'SHIPPING_METHOD_UNAVAILABLE');
        }
        const totalPaise = safeAdd(subtotalPaise, selectedShipping.chargePaise);
        const created = await OrderModel.create([{
          _id: orderId, shopId, customerId, orderNumber: orderNumber(), paymentMethod: input.paymentMethod,
          deliveryAddress: input.deliveryAddress, lines: snapshots, subtotalPaise,
          shippingSnapshot: {
            ...selectedShipping,
            pincode: shippingQuote.pincode,
            settingsId: shippingQuote.configuration.settingsId ?? undefined,
            configurationRevision: shippingQuote.configuration.revision,
            settingsUpdatedAt: shippingQuote.configuration.updatedAt ?? undefined,
          },
          shippingPaise: selectedShipping.chargePaise, discountPaise: 0, taxPaise: 0, totalPaise,
          reservationExpiresAt,
        }], { session });
        order = created[0]!;
        await OrderStatusHistoryModel.create([{
          shopId, orderId, toStatus: 'pending_payment', actorId: actor.subject, actorRole: actor.role,
        }], { session });
        await IdempotencyRecordModel.updateOne({ shopId, customerId, key }, { $set: { orderId } }, { session });
        cart.lines.splice(0, cart.lines.length);
        await cart.save({ session });
        await recordAuditEvent({ ...audit, actor, shopId, action: 'order.created', targetType: 'order', targetId: String(orderId) }, session);
      });
      return order!;
    } catch (error) {
      if (duplicateKey(error)) {
        const priorOrder = await existingIdempotentOrder(shopId, customerId, key, requestHash);
        if (priorOrder) return priorOrder;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  },

  async customerList(shopId: string, customerId: string, query: OrderListInput) {
    const filter: FilterQuery<Order> = { shopId, customerId, ...(query.cursor ? { _id: { $lt: query.cursor } } : {}) };
    const items = await OrderModel.find(filter).sort({ _id: -1 }).limit(query.limit).lean();
    return { items, nextCursor: items.length === query.limit ? String(items.at(-1)!._id) : null };
  },
  async customerDetail(shopId: string, customerId: string, orderId: string) {
    const order = await OrderModel.findOne({ _id: orderId, shopId, customerId }).lean();
    if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
    const timeline = await OrderStatusHistoryModel.find({ shopId, orderId }).sort({ createdAt: 1 }).lean();
    return { ...order, timeline };
  },
  async customerCancel(shopId: string, customerId: string, orderId: string, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const order = await OrderModel.findOne({ _id: orderId, shopId, customerId }).session(session);
        if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
        if (!['pending_payment', 'payment_review'].includes(order.status)) throw new AppError(409, 'Order can no longer be cancelled', 'INVALID_ORDER_TRANSITION');
        await releaseReservations(order, 'cancelled', actor, audit, session);
      });
    } finally { await session.endSession(); }
  },

  async adminList(shopId: string, query: OrderListInput) {
    const createdAt = query.from || query.to ? { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) } : undefined;
    const filter: FilterQuery<Order> = {
      shopId, ...(query.status ? { status: query.status } : {}), ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search ? { orderNumber: new RegExp(`^${query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') } : {}),
      ...(createdAt ? { createdAt } : {}), ...(query.cursor ? { _id: { $lt: query.cursor } } : {}),
    };
    const items = await OrderModel.find(filter).sort({ _id: -1 }).limit(query.limit).lean();
    return { items, nextCursor: items.length === query.limit ? String(items.at(-1)!._id) : null };
  },
  async adminDetail(shopId: string, orderId: string) {
    const order = await OrderModel.findOne({ _id: orderId, shopId }).lean();
    if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
    const timeline = await OrderStatusHistoryModel.find({ shopId, orderId }).sort({ createdAt: 1 }).lean();
    return { ...order, timeline };
  },
  async adminTransition(shopId: string, orderId: string, target: 'processing' | 'shipped' | 'delivered' | 'cancelled', note: string | undefined, actor: AuthPrincipal, audit: AuditContext) {
    const allowed: Record<string, readonly string[]> = { confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'], shipped: ['delivered'], pending_payment: ['cancelled'], payment_review: ['cancelled'] };
    const session = await mongoose.startSession();
    try {
      let result: InstanceType<typeof OrderModel> | undefined;
      await session.withTransaction(async () => {
        const order = await OrderModel.findOne({ _id: orderId, shopId }).session(session);
        if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
        if (!allowed[order.status]?.includes(target)) throw new AppError(409, 'Invalid order state transition', 'INVALID_ORDER_TRANSITION');
        if (target === 'cancelled') {
          if (await ShipmentModel.exists({ shopId, orderId, direction: { $ne: 'reverse' } }).session(session)) {
            throw new AppError(409, 'Orders with shipments require explicit return or fulfillment resolution', 'SHIPMENT_CANCELLATION_REQUIRES_RESOLUTION');
          }
          await releaseReservations(order, target, actor, audit, session, note);
          result = order;
          return;
        }
        if (target === 'delivered') {
          const shipments = await ShipmentModel.find({ shopId, orderId, direction: { $ne: 'reverse' }, status: { $in: ['delivered', 'picked_up'] } }).session(session).lean();
          const completed = new Map<string, number>();
          for (const shipment of shipments) for (const item of shipment.items) completed.set(String(item.orderLineId), (completed.get(String(item.orderLineId)) ?? 0) + item.quantity);
          if (!order.lines.every((line) => (completed.get(String(line._id)) ?? 0) >= line.quantity)) {
            throw new AppError(409, 'All fulfillable quantities must be completed before delivery', 'SHIPMENT_FULFILLMENT_INCOMPLETE');
          }
        }
        const fromStatus = order.status;
        order.status = target;
        order.fulfillmentStatus = target;
        await order.save({ session });
        await OrderStatusHistoryModel.create([{ shopId, orderId, fromStatus, toStatus: target, actorId: actor.subject, actorRole: actor.role, note }], { session });
        await recordAuditEvent({ ...audit, actor, shopId, action: `order.${target}`, targetType: 'order', targetId: orderId }, session);
        result = order;
      });
      return result!;
    } finally { await session.endSession(); }
  },
  async addNote(shopId: string, orderId: string, note: string, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let history: InstanceType<typeof OrderStatusHistoryModel> | undefined;
      await session.withTransaction(async () => {
        const order = await OrderModel.findOne({ _id: orderId, shopId }).session(session).lean();
        if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
        const created = await OrderStatusHistoryModel.create([{ shopId, orderId, fromStatus: order.status, toStatus: order.status, actorId: actor.subject, actorRole: actor.role, note }], { session });
        history = created[0]!;
        await recordAuditEvent({ ...audit, actor, shopId, action: 'order.note_added', targetType: 'order', targetId: orderId }, session);
      });
      return history!;
    } finally { await session.endSession(); }
  },
  async stats(shopId: string) {
    return OrderModel.aggregate<{ _id: string; count: number; totalPaise: number }>([
      { $match: { shopId: new Types.ObjectId(shopId) } },
      { $group: { _id: '$status', count: { $sum: 1 }, totalPaise: { $sum: '$totalPaise' } } },
    ]);
  },
};

export async function finalizeOrderReservationsInSession(shopId: string, orderId: string, audit: AuditContext, session: ClientSession): Promise<'finalized' | 'already_finalized' | 'unavailable'> {
  const order = await OrderModel.findOne({ _id: orderId, shopId }).session(session);
  if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
  const reservations = await OrderReservationModel.find({ shopId, orderId, status: 'active' }).session(session);
  if (!reservations.length) {
    if (await OrderReservationModel.exists({ shopId, orderId, status: 'finalized' }).session(session)) return 'already_finalized';
    return 'unavailable';
  }
  if (!['pending_payment', 'payment_review', 'confirmed'].includes(order.status)) return 'unavailable';
  for (const reservation of reservations) {
    const claimed = await OrderReservationModel.findOneAndUpdate({ _id: reservation._id, status: 'active' }, { $set: { status: 'finalized', finalizedAt: new Date() } }, { new: true, session });
    if (!claimed) return 'unavailable';
    const item = await InventoryItemModel.findOneAndUpdate(
      { _id: reservation.inventoryItemId, shopId, stockOnHand: { $gte: reservation.quantity }, reservedStock: { $gte: reservation.quantity } },
      { $inc: { stockOnHand: -reservation.quantity, reservedStock: -reservation.quantity } }, { new: true, session },
    );
    if (!item) throw new AppError(409, 'Inventory reservation is inconsistent', 'RESERVATION_INCONSISTENT');
    await InventoryMovementModel.create([{
      shopId, inventoryItemId: item._id, productId: reservation.productId, variantId: reservation.variantId,
      delta: -reservation.quantity, reason: 'sale', actorId: order.customerId, balanceAfter: item.stockOnHand,
    }], { session });
  }
  if (order.status !== 'confirmed') {
    const fromStatus = order.status;
    order.status = 'confirmed';
    order.paymentStatus = 'paid';
    await order.save({ session });
    await OrderStatusHistoryModel.create([{
      shopId, orderId, fromStatus, toStatus: 'confirmed', actorRole: 'system', note: 'Authorized payment verification finalized stock',
    }], { session });
  }
  await recordAuditEvent({ ...audit, shopId, action: 'inventory.reservations_finalized', targetType: 'order', targetId: orderId }, session);
  return 'finalized';
}

export async function finalizeOrderReservations(shopId: string, orderId: string, audit: AuditContext): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const result = await finalizeOrderReservationsInSession(shopId, orderId, audit, session);
      if (result === 'unavailable') throw new AppError(409, 'No active reservations', 'RESERVATION_NOT_ACTIVE');
    });
  } finally { await session.endSession(); }
}

export async function releaseExpiredReservations(limit = 100): Promise<number> {
  const reservations = await OrderReservationModel.find({ status: 'active', expiresAt: { $lte: new Date() } }).sort({ expiresAt: 1, _id: 1 }).limit(limit).lean();
  const orderIds = [...new Set(reservations.map((reservation) => String(reservation.orderId)))];
  let processed = 0;
  for (const orderId of orderIds) {
    const order = await OrderModel.findById(orderId).lean();
    if (!order || !['pending_payment', 'payment_review'].includes(order.status)) continue;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await OrderModel.findOne({ _id: orderId, status: { $in: ['pending_payment', 'payment_review'] } }).session(session);
        if (!current) return;
        await releaseReservations(current, 'expired', undefined, { requestId: `reservation-expiry:${orderId}`, shopId: String(current.shopId) }, session);
        processed += 1;
      });
    } finally { await session.endSession(); }
  }
  return processed;
}
