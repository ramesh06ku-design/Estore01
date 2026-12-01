import { Types, type PipelineStage } from 'mongoose';
import { CustomerModel } from '../customers/customer.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../inventory/inventory.model.js';
import { OrderModel } from '../orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel, ReconciliationExceptionModel } from '../payments/payment.model.js';
import { getEntitlementsReadOnly } from '../plans/entitlement.service.js';
import { ShopUsageModel } from '../plans/plan.model.js';
import { ProductModel } from '../products/product.model.js';
import { RefundReconciliationExceptionModel, RefundRequestModel, RefundTransactionModel } from '../refunds/refund.model.js';
import { ReturnRequestModel } from '../returns/return.model.js';
import { ShipmentModel } from '../shipments/shipment.model.js';
import type { DashboardInventoryInput, DashboardListInput, DashboardRangeInput } from './dashboard.validation.js';

const timezone = 'Asia/Kolkata';
const successfulPaymentTypes = ['payment_success', 'manual_approval'];
const successfulRefundTypes = ['provider_succeeded', 'manual_succeeded'];
const terminalForwardShipmentStatuses = ['delivered', 'picked_up', 'rto_received'];

function istDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}
export function resolveDashboardRange(input: Pick<DashboardRangeInput, 'from' | 'to'>): { from: Date; toExclusive: Date; fromDate: string; toDate: string } {
  const toDate = input.to ?? istDateString();
  const toStart = new Date(`${toDate}T00:00:00+05:30`);
  const fromDate = input.from ?? istDateString(new Date(toStart.getTime() - 29 * 86_400_000));
  return { from: new Date(`${fromDate}T00:00:00+05:30`), toExclusive: new Date(toStart.getTime() + 86_400_000), fromDate, toDate };
}
function dateMatch(field: string, dates: ReturnType<typeof resolveDashboardRange>) { return { [field]: { $gte: dates.from, $lt: dates.toExclusive } }; }
function cursorFilter(cursor?: string): Record<string, unknown> { return cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {}; }
function nextCursor(items: Array<{ _id: unknown }>, limit: number): string | null { return items.length === limit ? String(items.at(-1)!._id) : null; }

async function verifiedCollected(shopId: Types.ObjectId, dates?: ReturnType<typeof resolveDashboardRange>) {
  const result = await PaymentTransactionModel.aggregate<{ total: number; orders: number }>([
    { $match: { shopId, type: { $in: successfulPaymentTypes }, ...(dates ? dateMatch('occurredAt', dates) : {}) } },
    { $sort: { occurredAt: 1, _id: 1 } },
    { $group: { _id: '$orderId', amountPaise: { $first: '$amountPaise' } } },
    { $group: { _id: null, total: { $sum: '$amountPaise' }, orders: { $sum: 1 } } },
  ]);
  return { amountPaise: result[0]?.total ?? 0, orderCount: result[0]?.orders ?? 0 };
}
async function successfulRefunds(shopId: Types.ObjectId, dates?: ReturnType<typeof resolveDashboardRange>) {
  const result = await RefundTransactionModel.aggregate<{ total: number; refunds: number }>([
    { $match: { shopId, type: { $in: successfulRefundTypes }, ...(dates ? dateMatch('occurredAt', dates) : {}) } },
    { $group: { _id: '$refundRequestId', amountPaise: { $max: '$amountPaise' } } },
    { $group: { _id: null, total: { $sum: '$amountPaise' }, refunds: { $sum: 1 } } },
  ]);
  return { amountPaise: result[0]?.total ?? 0, refundCount: result[0]?.refunds ?? 0 };
}

export const dashboardService = {
  async overview(shopId: string) {
    const tenant = new Types.ObjectId(shopId);
    const [orderSummary, collected, refunds, totalCustomers, productCounts, inventoryCounts, pendingDirectUpi, paymentExceptions, refundExceptions, pendingShipments, pendingReturns] = await Promise.all([
      OrderModel.aggregate<{ totalOrders: number; grossOrderValuePaise: number; statusCounts: Array<{ status: string; count: number }> }>([
        { $match: { shopId: tenant } },
        { $facet: {
          totals: [{ $group: { _id: null, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'expired']] }, 0, '$totalPaise'] } } } }],
          statuses: [{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        } },
        { $project: { totalOrders: { $ifNull: [{ $arrayElemAt: ['$totals.totalOrders', 0] }, 0] }, grossOrderValuePaise: { $ifNull: [{ $arrayElemAt: ['$totals.grossOrderValuePaise', 0] }, 0] }, statusCounts: { $map: { input: '$statuses', as: 'item', in: { status: '$$item._id', count: '$$item.count' } } } } },
      ]),
      verifiedCollected(tenant), successfulRefunds(tenant), CustomerModel.countDocuments({ shopId: tenant }),
      ProductModel.aggregate<{ _id: string; count: number }>([{ $match: { shopId: tenant, status: { $in: ['published', 'draft'] } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      InventoryItemModel.aggregate<{ lowStock: number; outOfStock: number }>([
        { $match: { shopId: tenant } }, { $project: { available: { $subtract: ['$stockOnHand', '$reservedStock'] }, lowStockThreshold: 1 } },
        { $group: { _id: null, lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$available', 0] }, { $lte: ['$available', '$lowStockThreshold'] }] }, 1, 0] } }, outOfStock: { $sum: { $cond: [{ $lte: ['$available', 0] }, 1, 0] } } } }, { $project: { _id: 0, lowStock: 1, outOfStock: 1 } },
      ]),
      PaymentAttemptModel.countDocuments({ shopId: tenant, method: 'direct_upi', status: 'requires_review' }),
      ReconciliationExceptionModel.countDocuments({ shopId: tenant, status: { $in: ['open', 'retrying'] } }),
      RefundReconciliationExceptionModel.countDocuments({ shopId: tenant, status: { $in: ['open', 'retrying'] } }),
      ShipmentModel.countDocuments({ shopId: tenant, direction: { $ne: 'reverse' }, status: { $nin: terminalForwardShipmentStatuses } }),
      ReturnRequestModel.countDocuments({ shopId: tenant, status: { $in: ['requested', 'under_review'] } }),
    ]);
    const products = Object.fromEntries(productCounts.map((item) => [item._id, item.count]));
    return {
      orders: orderSummary[0] ?? { totalOrders: 0, grossOrderValuePaise: 0, statusCounts: [] },
      financials: { verifiedCollectedPaise: collected.amountPaise, successfulRefundsPaise: refunds.amountPaise, netCollectedPaise: collected.amountPaise - refunds.amountPaise },
      customers: { total: totalCustomers }, products: { active: products.published ?? 0, draft: products.draft ?? 0 },
      inventory: inventoryCounts[0] ?? { lowStock: 0, outOfStock: 0 },
      operations: { pendingDirectUpiVerification: pendingDirectUpi, openPaymentExceptions: paymentExceptions, openRefundExceptions: refundExceptions, pendingShipments, pendingReturns },
    };
  },

  async sales(shopId: string, input: DashboardRangeInput) {
    const tenant = new Types.ObjectId(shopId); const dates = resolveDashboardRange(input);
    const unit = input.granularity === 'weekly' ? 'week' : input.granularity === 'monthly' ? 'month' : 'day';
    const truncate = { date: '$occurredAt', unit, timezone, ...(unit === 'week' ? { startOfWeek: 'Monday' } : {}) };
    const orderTruncate = { date: '$createdAt', unit, timezone, ...(unit === 'week' ? { startOfWeek: 'Monday' } : {}) };
    const [collected, refunds, orderStats, orderStatuses, orderSeries, paymentSeries, refundSeries, methodBreakdown, topProducts] = await Promise.all([
      verifiedCollected(tenant, dates), successfulRefunds(tenant, dates),
      OrderModel.aggregate<{ totalOrders: number; grossOrderValuePaise: number }>([
        { $match: { shopId: tenant, ...dateMatch('createdAt', dates), status: { $nin: ['cancelled', 'expired'] } } },
        { $group: { _id: null, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: '$totalPaise' } } },
      ]),
      OrderModel.aggregate<{ status: string; count: number }>([{ $match: { shopId: tenant, ...dateMatch('createdAt', dates) } }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $project: { _id: 0, status: '$_id', count: 1 } }, { $sort: { status: 1 } }]),
      OrderModel.aggregate<{ periodStart: Date; totalOrders: number; grossOrderValuePaise: number }>([
        { $match: { shopId: tenant, ...dateMatch('createdAt', dates), status: { $nin: ['cancelled', 'expired'] } } },
        { $group: { _id: { $dateTrunc: orderTruncate }, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: '$totalPaise' } } },
        { $project: { _id: 0, periodStart: '$_id', totalOrders: 1, grossOrderValuePaise: 1 } }, { $sort: { periodStart: 1 } },
      ]),
      PaymentTransactionModel.aggregate<{ periodStart: Date; amountPaise: number; orderCount: number }>([
        { $match: { shopId: tenant, type: { $in: successfulPaymentTypes }, ...dateMatch('occurredAt', dates) } }, { $sort: { occurredAt: 1, _id: 1 } },
        { $group: { _id: '$orderId', amountPaise: { $first: '$amountPaise' }, occurredAt: { $first: '$occurredAt' } } },
        { $group: { _id: { $dateTrunc: truncate }, amountPaise: { $sum: '$amountPaise' }, orderCount: { $sum: 1 } } },
        { $project: { _id: 0, periodStart: '$_id', amountPaise: 1, orderCount: 1 } }, { $sort: { periodStart: 1 } },
      ]),
      RefundTransactionModel.aggregate<{ periodStart: Date; amountPaise: number; refundCount: number }>([
        { $match: { shopId: tenant, type: { $in: successfulRefundTypes }, ...dateMatch('occurredAt', dates) } },
        { $group: { _id: '$refundRequestId', amountPaise: { $max: '$amountPaise' }, occurredAt: { $min: '$occurredAt' } } },
        { $group: { _id: { $dateTrunc: truncate }, amountPaise: { $sum: '$amountPaise' }, refundCount: { $sum: 1 } } },
        { $project: { _id: 0, periodStart: '$_id', amountPaise: 1, refundCount: 1 } }, { $sort: { periodStart: 1 } },
      ]),
      PaymentTransactionModel.aggregate<{ method: string; amountPaise: number; orderCount: number }>([
        { $match: { shopId: tenant, type: { $in: successfulPaymentTypes }, ...dateMatch('occurredAt', dates) } }, { $sort: { occurredAt: 1, _id: 1 } },
        { $group: { _id: '$orderId', amountPaise: { $first: '$amountPaise' }, attemptId: { $first: '$attemptId' } } },
        { $lookup: { from: 'paymentattempts', localField: 'attemptId', foreignField: '_id', as: 'attempt' } }, { $unwind: '$attempt' },
        { $group: { _id: '$attempt.method', amountPaise: { $sum: '$amountPaise' }, orderCount: { $sum: 1 } } },
        { $project: { _id: 0, method: '$_id', amountPaise: 1, orderCount: 1 } }, { $sort: { method: 1 } },
      ]),
      OrderModel.aggregate<{ productId: Types.ObjectId; name: string; sku?: string; quantity: number; grossSalesPaise: number }>([
        { $match: { shopId: tenant, paymentStatus: 'paid', ...dateMatch('createdAt', dates) } }, { $unwind: '$lines' },
        { $group: { _id: '$lines.productId', name: { $first: '$lines.name' }, sku: { $first: '$lines.sku' }, quantity: { $sum: '$lines.quantity' }, grossSalesPaise: { $sum: '$lines.lineTotalPaise' } } },
        { $sort: { quantity: -1, grossSalesPaise: -1, _id: 1 } }, { $limit: 20 },
        { $project: { _id: 0, productId: '$_id', name: 1, sku: 1, quantity: 1, grossSalesPaise: 1 } },
      ]),
    ]);
    const orders = orderStats[0] ?? { totalOrders: 0, grossOrderValuePaise: 0 };
    return { range: { from: dates.fromDate, to: dates.toDate, timezone, granularity: input.granularity }, summary: { ...orders, averageOrderValuePaise: orders.totalOrders ? Math.round(orders.grossOrderValuePaise / orders.totalOrders) : 0, verifiedCollectedPaise: collected.amountPaise, successfulRefundsPaise: refunds.amountPaise, netCollectedPaise: collected.amountPaise - refunds.amountPaise }, orderSeries, paymentSeries, refundSeries, paymentMethodBreakdown: methodBreakdown, orderStatusDistribution: orderStatuses, topSellingProducts: topProducts };
  },

  async inventory(shopId: string, input: DashboardInventoryInput) {
    const tenant = new Types.ObjectId(shopId); const dates = resolveDashboardRange(input);
    const basePipeline: PipelineStage[] = [
      { $match: { shopId: tenant, ...cursorFilter(input.cursor) } },
      { $addFields: { availableStock: { $subtract: ['$stockOnHand', '$reservedStock'] } } },
      { $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'product' } },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      { $project: { productId: 1, variantId: 1, productName: '$product.name', productStatus: '$product.status', stockOnHand: 1, reservedStock: 1, availableStock: 1, damagedStock: 1, nonResellableStock: 1, lowStockThreshold: 1 } },
    ];
    const [totals, lowStock, outOfStock, movements, usage, plan] = await Promise.all([
      InventoryItemModel.aggregate<{ stockOnHand: number; reservedStock: number; availableStock: number; damagedStock: number; nonResellableStock: number }>([
        { $match: { shopId: tenant } }, { $group: { _id: null, stockOnHand: { $sum: '$stockOnHand' }, reservedStock: { $sum: '$reservedStock' }, damagedStock: { $sum: '$damagedStock' }, nonResellableStock: { $sum: '$nonResellableStock' } } },
        { $addFields: { availableStock: { $subtract: ['$stockOnHand', '$reservedStock'] } } }, { $project: { _id: 0 } },
      ]),
      InventoryItemModel.aggregate([...basePipeline, { $match: { availableStock: { $gt: 0 }, $expr: { $lte: ['$availableStock', '$lowStockThreshold'] } } }, { $sort: { availableStock: 1, _id: -1 } }, { $limit: input.limit }]),
      InventoryItemModel.aggregate([...basePipeline, { $match: { availableStock: { $lte: 0 } } }, { $sort: { availableStock: 1, _id: -1 } }, { $limit: input.limit }]),
      InventoryMovementModel.aggregate<{ reason: string; bucket: string; movementCount: number; netDelta: number; quantity: number }>([
        { $match: { shopId: tenant, ...dateMatch('createdAt', dates) } }, { $group: { _id: { reason: '$reason', bucket: '$bucket' }, movementCount: { $sum: 1 }, netDelta: { $sum: '$delta' }, quantity: { $sum: { $ifNull: ['$quantity', { $abs: '$delta' }] } } } },
        { $project: { _id: 0, reason: '$_id.reason', bucket: '$_id.bucket', movementCount: 1, netDelta: 1, quantity: 1 } }, { $sort: { reason: 1, bucket: 1 } },
      ]),
      ShopUsageModel.findOne({ shopId: tenant }).lean(), getEntitlementsReadOnly(shopId),
    ]);
    const publicationLimit = plan.limits?.publishedProducts ?? 0;
    return { range: { from: dates.fromDate, to: dates.toDate, timezone }, totals: totals[0] ?? { stockOnHand: 0, reservedStock: 0, availableStock: 0, damagedStock: 0, nonResellableStock: 0 }, lowStock, outOfStock, movementSummary: movements, publicationQuota: { used: usage?.publishedProducts ?? 0, limit: publicationLimit, remaining: Math.max(0, publicationLimit - (usage?.publishedProducts ?? 0)), overLimit: (usage?.publishedProducts ?? 0) > publicationLimit }, nextCursor: [...lowStock, ...outOfStock].length ? String([...lowStock, ...outOfStock].at(-1)!._id) : null };
  },

  async orders(shopId: string, input: DashboardListInput) {
    const tenant = new Types.ObjectId(shopId); const common = { shopId: tenant, ...cursorFilter(input.cursor) };
    const projection = 'orderNumber status paymentStatus fulfillmentStatus totalPaise paymentMethod customerId createdAt';
    const [recentOrders, awaitingPaymentVerification, requiringFulfillment, candidates] = await Promise.all([
      OrderModel.find(common).select(projection).sort({ _id: -1 }).limit(input.limit).lean(),
      OrderModel.find({ ...common, $or: [{ status: 'payment_review' }, { paymentStatus: 'pending_review' }] }).select(projection).sort({ _id: -1 }).limit(input.limit).lean(),
      OrderModel.find({ ...common, paymentStatus: 'paid', fulfillmentStatus: { $in: ['unfulfilled', 'processing'] } }).select(projection).sort({ _id: -1 }).limit(input.limit).lean(),
      OrderModel.find({ ...common, paymentStatus: 'paid', fulfillmentStatus: { $in: ['processing', 'shipped'] } }).select(`${projection} lines`).sort({ _id: -1 }).limit(100).lean(),
    ]);
    const candidateIds = candidates.map((order) => order._id);
    const allocations = candidateIds.length ? await ShipmentModel.aggregate<{ _id: Types.ObjectId; quantity: number }>([
      { $match: { shopId: tenant, orderId: { $in: candidateIds }, direction: { $ne: 'reverse' } } }, { $unwind: '$items' }, { $group: { _id: '$orderId', quantity: { $sum: '$items.quantity' } } },
    ]) : [];
    const allocated = new Map(allocations.map((item) => [String(item._id), item.quantity]));
    const partiallyShipped = candidates.filter((order) => { const quantity = allocated.get(String(order._id)) ?? 0; const ordered = order.lines.reduce((sum, line) => sum + line.quantity, 0); return quantity > 0 && quantity < ordered; }).slice(0, input.limit).map(({ lines: _lines, ...order }) => order);
    return { recentOrders, awaitingPaymentVerification, requiringFulfillment, partiallyShipped, nextCursor: recentOrders.length === input.limit ? String(recentOrders.at(-1)!._id) : null };
  },

  async payments(shopId: string, input: DashboardListInput) {
    const tenant = new Types.ObjectId(shopId); const cursor = cursorFilter(input.cursor);
    const [pendingDirectUpi, paymentExceptions, refundsAwaitingAction, refundExceptions] = await Promise.all([
      PaymentAttemptModel.find({ shopId: tenant, method: 'direct_upi', status: 'requires_review', ...cursor }).select('orderId customerId amountPaise manualUtr proofSubmittedAt createdAt status').sort({ _id: -1 }).limit(input.limit).lean(),
      ReconciliationExceptionModel.find({ shopId: tenant, status: { $in: ['open', 'retrying'] }, ...cursor }).select('orderId attemptId type status attempts createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
      RefundRequestModel.find({ shopId: tenant, status: { $in: ['pending', 'failed', 'manual_review'] }, ...cursor }).select('orderId returnRequestId provider status amountPaise failureCode createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
      RefundReconciliationExceptionModel.find({ shopId: tenant, status: { $in: ['open', 'retrying'] }, ...cursor }).select('orderId refundRequestId type status attempts createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
    ]);
    return { pendingDirectUpi, paymentExceptions, refundsAwaitingAction, refundExceptions, nextCursors: { pendingDirectUpi: nextCursor(pendingDirectUpi, input.limit), paymentExceptions: nextCursor(paymentExceptions, input.limit), refundsAwaitingAction: nextCursor(refundsAwaitingAction, input.limit), refundExceptions: nextCursor(refundExceptions, input.limit) } };
  },

  async fulfillment(shopId: string, input: DashboardListInput) {
    const tenant = new Types.ObjectId(shopId); const cursor = cursorFilter(input.cursor);
    const [pendingShipments, shipmentExceptions, returnsAwaitingReview, rtoSummary] = await Promise.all([
      ShipmentModel.find({ shopId: tenant, direction: { $ne: 'reverse' }, status: { $nin: terminalForwardShipmentStatuses }, ...cursor }).select('orderId fulfillmentType status courierName awbNumber retry createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
      ShipmentModel.find({ shopId: tenant, direction: { $ne: 'reverse' }, $or: [{ status: { $in: ['delivery_failed', 'pickup_failed'] } }, { 'retry.status': 'dead' }], ...cursor }).select('orderId fulfillmentType status courierName awbNumber retry createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
      ReturnRequestModel.find({ shopId: tenant, status: { $in: ['requested', 'under_review'] }, ...cursor }).select('orderId customerId status reason returnDeadlineAt createdAt').sort({ _id: -1 }).limit(input.limit).lean(),
      ShipmentModel.aggregate<{ status: string; count: number }>([{ $match: { shopId: tenant, status: { $in: ['rto_initiated', 'rto_received'] } } }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $project: { _id: 0, status: '$_id', count: 1 } }]),
    ]);
    return { pendingShipments, shipmentExceptions, returnsAwaitingReview, rtoSummary, nextCursors: { pendingShipments: nextCursor(pendingShipments, input.limit), shipmentExceptions: nextCursor(shipmentExceptions, input.limit), returnsAwaitingReview: nextCursor(returnsAwaitingReview, input.limit) } };
  },

  async alerts(shopId: string, input: DashboardListInput) {
    const tenant = new Types.ObjectId(shopId);
    const [lowStock, outOfStock, directUpi, paymentExceptions, refundExceptions, shipmentExceptions, returnsReview, refundsAction] = await Promise.all([
      InventoryItemModel.countDocuments({ shopId: tenant, $expr: { $and: [{ $gt: [{ $subtract: ['$stockOnHand', '$reservedStock'] }, 0] }, { $lte: [{ $subtract: ['$stockOnHand', '$reservedStock'] }, '$lowStockThreshold'] }] } }),
      InventoryItemModel.countDocuments({ shopId: tenant, $expr: { $lte: [{ $subtract: ['$stockOnHand', '$reservedStock'] }, 0] } }),
      PaymentAttemptModel.countDocuments({ shopId: tenant, method: 'direct_upi', status: 'requires_review' }), ReconciliationExceptionModel.countDocuments({ shopId: tenant, status: { $in: ['open', 'retrying'] } }),
      RefundReconciliationExceptionModel.countDocuments({ shopId: tenant, status: { $in: ['open', 'retrying'] } }), ShipmentModel.countDocuments({ shopId: tenant, $or: [{ status: { $in: ['delivery_failed', 'pickup_failed'] } }, { 'retry.status': 'dead' }] }),
      ReturnRequestModel.countDocuments({ shopId: tenant, status: { $in: ['requested', 'under_review'] } }), RefundRequestModel.countDocuments({ shopId: tenant, status: { $in: ['pending', 'failed', 'manual_review'] } }),
    ]);
    const alerts = [
      ['out_of_stock', 'critical', outOfStock], ['shipment_exception', 'critical', shipmentExceptions], ['refund_exception', 'critical', refundExceptions],
      ['low_stock', 'warning', lowStock], ['direct_upi_review', 'warning', directUpi], ['payment_exception', 'warning', paymentExceptions],
      ['return_review', 'info', returnsReview], ['refund_action', 'info', refundsAction],
    ].filter(([, , count]) => Number(count) > 0).slice(0, input.limit).map(([code, severity, count]) => ({ code, severity, count }));
    return { alerts, total: alerts.reduce((sum, item) => sum + Number(item.count), 0) };
  },
};
