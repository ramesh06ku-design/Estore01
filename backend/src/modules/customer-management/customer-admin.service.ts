import mongoose, { Types, type FilterQuery } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { revokeAllIdentitySessions } from '../auth/session.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CustomerModel, type Customer } from '../customers/customer.model.js';
import { OrderModel } from '../orders/order.model.js';
import { PaymentTransactionModel } from '../payments/payment.model.js';
import { RefundRequestModel, RefundTransactionModel } from '../refunds/refund.model.js';
import { ReturnRequestModel } from '../returns/return.model.js';
import type { CustomerDirectoryInput, CustomerHistoryInput } from './customer-admin.validation.js';

function escapeRegex(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function cursor(input?: string): Record<string, unknown> { return input ? { _id: { $lt: new Types.ObjectId(input) } } : {}; }
function safeCustomer(customer: Record<string, unknown>) {
  return { id: String(customer._id), email: customer.emailNormalized, displayName: customer.displayName, status: customer.status, emailVerifiedAt: customer.emailVerifiedAt, lastLoginAt: customer.lastLoginAt, registeredAt: customer.createdAt, updatedAt: customer.updatedAt };
}
async function owned(shopId: string, customerId: string) {
  const customer = await CustomerModel.findOne({ _id: customerId, shopId }).lean();
  if (!customer) throw new AppError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  return customer;
}

export const customerAdminService = {
  async list(shopId: string, input: CustomerDirectoryInput) {
    const filter: FilterQuery<Customer> = { shopId, ...(input.status ? { status: input.status } : {}) };
    const search = input.search ? new RegExp(`^${escapeRegex(input.search)}`, 'i') : null;
    const searchClause: FilterQuery<Customer> | null = search ? { $or: [{ emailNormalized: search }, { displayName: search }] } : null;
    let cursorClause: FilterQuery<Customer> | null = null;
    if (input.cursor) {
      if (input.sort === 'newest' || input.sort === 'oldest') cursorClause = { _id: { [input.sort === 'oldest' ? '$gt' : '$lt']: new Types.ObjectId(input.cursor) } };
      else {
        const boundary = await CustomerModel.findOne({ _id: input.cursor, shopId }).select('displayName').lean();
        if (!boundary) throw new AppError(400, 'Invalid customer cursor', 'INVALID_CURSOR');
        const operator = input.sort === 'name_asc' ? '$gt' : '$lt';
        cursorClause = { $or: [{ displayName: { [operator]: boundary.displayName } }, { displayName: boundary.displayName, _id: { [operator]: boundary._id } }] };
      }
    }
    if (searchClause || cursorClause) filter.$and = [searchClause, cursorClause].filter((clause): clause is FilterQuery<Customer> => clause !== null);
    const sort = input.sort === 'oldest' ? { _id: 1 as const } : input.sort === 'name_asc' ? { displayName: 1 as const, _id: 1 as const } : input.sort === 'name_desc' ? { displayName: -1 as const, _id: -1 as const } : { _id: -1 as const };
    const items = await CustomerModel.find(filter).select('emailNormalized displayName status emailVerifiedAt lastLoginAt createdAt updatedAt').sort(sort).limit(input.limit).lean();
    const ids = items.map((item) => item._id);
    const lastOrders = ids.length ? await OrderModel.aggregate<{ _id: Types.ObjectId; orderId: Types.ObjectId; orderNumber: string; status: string; totalPaise: number; createdAt: Date }>([
      { $match: { shopId: new Types.ObjectId(shopId), customerId: { $in: ids } } }, { $sort: { createdAt: -1, _id: -1 } },
      { $group: { _id: '$customerId', orderId: { $first: '$_id' }, orderNumber: { $first: '$orderNumber' }, status: { $first: '$status' }, totalPaise: { $first: '$totalPaise' }, createdAt: { $first: '$createdAt' } } },
    ]) : [];
    const byCustomer = new Map(lastOrders.map((order) => [String(order._id), order]));
    return { items: items.map((item) => ({ ...safeCustomer(item as unknown as Record<string, unknown>), lastOrder: byCustomer.get(String(item._id)) ?? null })), nextCursor: items.length === input.limit ? String(items.at(-1)!._id) : null };
  },
  async profile(shopId: string, customerId: string) {
    const customer = await owned(shopId, customerId); const tenant = new Types.ObjectId(shopId); const subject = new Types.ObjectId(customerId);
    const [orders, collected, refunds, lastOrder, addressOrders, returnsCount] = await Promise.all([
      OrderModel.aggregate<{ totalOrders: number; grossOrderValuePaise: number }>([{ $match: { shopId: tenant, customerId: subject, status: { $nin: ['cancelled', 'expired'] } } }, { $group: { _id: null, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: '$totalPaise' } } }]),
      PaymentTransactionModel.aggregate<{ total: number }>([{ $match: { shopId: tenant, type: { $in: ['payment_success', 'manual_approval'] } } }, { $lookup: { from: 'orders', localField: 'orderId', foreignField: '_id', as: 'order' } }, { $unwind: '$order' }, { $match: { 'order.customerId': subject } }, { $sort: { occurredAt: 1, _id: 1 } }, { $group: { _id: '$orderId', amount: { $first: '$amountPaise' } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      RefundTransactionModel.aggregate<{ total: number }>([{ $match: { shopId: tenant, type: { $in: ['provider_succeeded', 'manual_succeeded'] } } }, { $lookup: { from: 'orders', localField: 'orderId', foreignField: '_id', as: 'order' } }, { $unwind: '$order' }, { $match: { 'order.customerId': subject } }, { $group: { _id: '$refundRequestId', amount: { $max: '$amountPaise' } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      OrderModel.findOne({ shopId, customerId }).select('orderNumber status paymentStatus fulfillmentStatus totalPaise createdAt').sort({ _id: -1 }).lean(),
      OrderModel.find({ shopId, customerId }).select('deliveryAddress createdAt').sort({ _id: -1 }).limit(20).lean(), ReturnRequestModel.countDocuments({ shopId, customerId }),
    ]);
    const seen = new Set<string>(); const addresses = addressOrders.flatMap((order) => { const address = order.deliveryAddress; const key = JSON.stringify(address); if (seen.has(key)) return []; seen.add(key); return [{ ...address, lastUsedAt: order.createdAt }]; }).slice(0, 10);
    const verifiedCollectedPaise = collected[0]?.total ?? 0; const successfulRefundsPaise = refunds[0]?.total ?? 0;
    return { customer: safeCustomer(customer as unknown as Record<string, unknown>), statistics: { totalOrders: orders[0]?.totalOrders ?? 0, grossOrderValuePaise: orders[0]?.grossOrderValuePaise ?? 0, verifiedCollectedPaise, successfulRefundsPaise, netCollectedPaise: verifiedCollectedPaise - successfulRefundsPaise, returns: returnsCount }, lastOrder, addresses };
  },
  async orders(shopId: string, customerId: string, input: CustomerHistoryInput) { await owned(shopId, customerId); const items = await OrderModel.find({ shopId, customerId, ...cursor(input.cursor) }).select('orderNumber status paymentStatus fulfillmentStatus paymentMethod totalPaise deliveryAddress createdAt').sort({ _id: -1 }).limit(input.limit).lean(); return { items, nextCursor: items.length === input.limit ? String(items.at(-1)!._id) : null }; },
  async returns(shopId: string, customerId: string, input: CustomerHistoryInput) { await owned(shopId, customerId); const items = await ReturnRequestModel.find({ shopId, customerId, ...cursor(input.cursor) }).select('orderId status refundStatus reason returnDeadlineAt createdAt').sort({ _id: -1 }).limit(input.limit).lean(); const ids = items.map((item) => item._id); const refunds = ids.length ? await RefundRequestModel.find({ shopId, customerId, returnRequestId: { $in: ids } }).select('returnRequestId provider status amountPaise completedAt createdAt').lean() : []; const grouped = new Map<string, typeof refunds>(); for (const refund of refunds) { const key = String(refund.returnRequestId); grouped.set(key, [...(grouped.get(key) ?? []), refund]); } return { items: items.map((item) => ({ ...item, refunds: grouped.get(String(item._id)) ?? [] })), nextCursor: items.length === input.limit ? String(items.at(-1)!._id) : null }; },
  async setStatus(shopId: string, customerId: string, status: 'active' | 'disabled', reason: string, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession(); try { let result: InstanceType<typeof CustomerModel> | null = null; await session.withTransaction(async () => { const customer = await CustomerModel.findOne({ _id: customerId, shopId }).session(session); if (!customer) throw new AppError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND'); if (customer.status === status) { result = customer; return; } if (status === 'disabled' && await OrderModel.exists({ shopId, customerId, status: { $in: ['confirmed', 'processing', 'shipped'] } }).session(session)) throw new AppError(409, 'Customer has active orders that must be resolved first', 'CUSTOMER_HAS_ACTIVE_ORDERS'); customer.status = status; await customer.save({ session }); if (status === 'disabled') await revokeAllIdentitySessions({ domain: 'customer', subjectId: customerId, shopId, reason: 'customer_disabled_by_shop' }, session); await recordAuditEvent({ ...audit, actor, shopId, action: `customer.${status === 'active' ? 'activated' : 'disabled'}`, targetType: 'customer', targetId: customerId, metadata: { reason } }, session); result = customer; }); return safeCustomer(result!.toObject() as Record<string, unknown>); } finally { await session.endSession(); }
  },
};
