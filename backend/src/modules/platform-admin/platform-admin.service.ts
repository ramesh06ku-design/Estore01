import mongoose, { Types, type PipelineStage } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { AuditEventModel } from '../audit/audit.model.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { revokeAllIdentitySessions } from '../auth/session.service.js';
import { ShopMemberModel } from '../auth/shop-member.model.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CustomerModel } from '../customers/customer.model.js';
import { dashboardService, resolveDashboardRange } from '../dashboard/dashboard.service.js';
import { OrderModel } from '../orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel, ReconciliationExceptionModel } from '../payments/payment.model.js';
import { ProductModel } from '../products/product.model.js';
import { RefundReconciliationExceptionModel, RefundRequestModel, RefundTransactionModel } from '../refunds/refund.model.js';
import { ReturnRequestModel } from '../returns/return.model.js';
import { ShipmentModel } from '../shipments/shipment.model.js';
import { ShopInvitationModel } from '../shop-members/shop-invitation.model.js';
import { PlanModel, ShopUsageModel } from '../plans/plan.model.js';
import { ShopModel } from '../shops/shop.model.js';
import { shopService } from '../shops/shop.service.js';
import type { DashboardRangeInput } from '../dashboard/dashboard.validation.js';
import type { PlatformShopListInput } from './platform-admin.validation.js';
import { hashPassword } from '../auth/password.js';

const successfulPaymentTypes = ['payment_success', 'manual_approval'];
const successfulRefundTypes = ['provider_succeeded', 'manual_succeeded'];
function page<T extends { _id: unknown }>(items: T[], limit: number) { return { items, nextCursor: items.length === limit ? String(items.at(-1)!._id) : null }; }
function id(value: string) { return new Types.ObjectId(value); }
function missingTextIndex(error: unknown) { return typeof error === 'object' && error !== null && (('code' in error && error.code === 27) || ('message' in error && typeof error.message === 'string' && error.message.includes('text index required'))); }
async function financials(shopId?: Types.ObjectId, dates?: ReturnType<typeof resolveDashboardRange>) {
  const paymentMatch = { ...(shopId ? { shopId } : {}), type: { $in: successfulPaymentTypes }, ...(dates ? { occurredAt: { $gte: dates.from, $lt: dates.toExclusive } } : {}) };
  const refundMatch = { ...(shopId ? { shopId } : {}), type: { $in: successfulRefundTypes }, ...(dates ? { occurredAt: { $gte: dates.from, $lt: dates.toExclusive } } : {}) };
  const [payments, refunds] = await Promise.all([
    PaymentTransactionModel.aggregate<{ amountPaise: number; count: number }>([{ $match: paymentMatch }, { $sort: { occurredAt: 1, _id: 1 } }, { $group: { _id: '$orderId', amount: { $first: '$amountPaise' } } }, { $group: { _id: null, amountPaise: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    RefundTransactionModel.aggregate<{ amountPaise: number; count: number }>([{ $match: refundMatch }, { $group: { _id: '$refundRequestId', amount: { $max: '$amountPaise' } } }, { $group: { _id: null, amountPaise: { $sum: '$amount' }, count: { $sum: 1 } } }]),
  ]);
  const collectedPaise = payments[0]?.amountPaise ?? 0; const refundedPaise = refunds[0]?.amountPaise ?? 0;
  return { verifiedCustomerCollectionPaise: collectedPaise, successfulCustomerRefundsPaise: refundedPaise, netCustomerCollectionPaise: collectedPaise - refundedPaise, verifiedOrderCount: payments[0]?.count ?? 0, successfulRefundCount: refunds[0]?.count ?? 0 };
}
async function ensureShop(shopId: string) { const shop = await ShopModel.findById(shopId).lean(); if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND'); return shop; }

export const platformAdminService = {
  async overview() {
    const [shopStatuses, recentShops, totalAdmins, totalCustomers, totalProducts, orderTotals, money, alerts] = await Promise.all([
      ShopModel.aggregate<{ status: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $project: { _id: 0, status: '$_id', count: 1 } }]),
      ShopModel.find().select('name slug status planCode createdAt').sort({ _id: -1 }).limit(10).lean(),
      ShopMemberModel.countDocuments(), CustomerModel.countDocuments(), ProductModel.countDocuments({ status: { $ne: 'archived' } }),
      OrderModel.aggregate<{ totalOrders: number; grossOrderValuePaise: number }>([{ $group: { _id: null, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'expired']] }, 0, '$totalPaise'] } } } }]),
      financials(),
      Promise.all([ShopModel.countDocuments({ status: 'pending' }), PaymentAttemptModel.countDocuments({ method: 'direct_upi', status: 'requires_review' }), ReconciliationExceptionModel.countDocuments({ status: { $in: ['open', 'retrying'] } }), RefundReconciliationExceptionModel.countDocuments({ status: { $in: ['open', 'retrying'] } }), ShipmentModel.countDocuments({ $or: [{ status: { $in: ['delivery_failed', 'pickup_failed'] } }, { 'retry.status': 'dead' }] }), ReturnRequestModel.countDocuments({ status: { $in: ['requested', 'under_review'] } }), RefundRequestModel.countDocuments({ status: { $in: ['pending', 'failed', 'manual_review'] } })]),
    ]);
    const byStatus = Object.fromEntries(shopStatuses.map((item) => [item.status, item.count])); const totalShops = shopStatuses.reduce((sum, item) => sum + item.count, 0);
    return { shops: { total: totalShops, active: byStatus.active ?? 0, suspended: byStatus.suspended ?? 0, pending: byStatus.pending ?? 0, byStatus }, identities: { shopAdministrators: totalAdmins, customers: totalCustomers }, catalog: { products: totalProducts }, orders: orderTotals[0] ?? { totalOrders: 0, grossOrderValuePaise: 0 }, customerPayments: money, platformRevenue: null, recentShops, alerts: { pendingShopApprovals: alerts[0], pendingDirectUpiVerification: alerts[1], openPaymentExceptions: alerts[2], openRefundExceptions: alerts[3], shipmentExceptions: alerts[4], returnsAwaitingReview: alerts[5], refundsAwaitingAction: alerts[6] } };
  },
  async trends(input: DashboardRangeInput) {
    const dates = resolveDashboardRange(input); const unit = input.granularity === 'weekly' ? 'week' : input.granularity === 'monthly' ? 'month' : 'day'; const trunc = (field: string) => ({ date: `$${field}`, unit, timezone: 'Asia/Kolkata', ...(unit === 'week' ? { startOfWeek: 'Monday' } : {}) });
    const [shopRegistrations, orders, money] = await Promise.all([
      ShopModel.aggregate([{ $match: { createdAt: { $gte: dates.from, $lt: dates.toExclusive } } }, { $group: { _id: { $dateTrunc: trunc('createdAt') }, count: { $sum: 1 } } }, { $project: { _id: 0, periodStart: '$_id', count: 1 } }, { $sort: { periodStart: 1 } }]),
      OrderModel.aggregate([{ $match: { createdAt: { $gte: dates.from, $lt: dates.toExclusive } } }, { $group: { _id: { $dateTrunc: trunc('createdAt') }, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'expired']] }, 0, '$totalPaise'] } } } }, { $project: { _id: 0, periodStart: '$_id', totalOrders: 1, grossOrderValuePaise: 1 } }, { $sort: { periodStart: 1 } }]), financials(undefined, dates),
    ]);
    return { range: { from: dates.fromDate, to: dates.toDate, timezone: 'Asia/Kolkata', granularity: input.granularity }, shopRegistrations, orders, customerPayments: money, platformRevenue: null };
  },
  async shops(input: PlatformShopListInput) {
    const match: Record<string, unknown> = { ...(input.cursor ? { _id: { $lt: id(input.cursor) } } : {}), ...(input.status ? { status: input.status } : {}), ...(input.planCode ? { planCode: input.planCode } : {}), ...(input.search ? { $text: { $search: input.search } } : {}) };
    if (input.from || input.to) { const dates = resolveDashboardRange({ from: input.from, to: input.to }); match.createdAt = { $gte: dates.from, $lt: dates.toExclusive }; }
    const pipeline: PipelineStage[] = [{ $match: match }, { $sort: { _id: -1 } }, { $limit: input.limit }, { $lookup: { from: 'shopmembers', let: { shop: '$_id' }, pipeline: [{ $match: { $expr: { $eq: ['$shopId', '$$shop'] }, status: 'active' } }, { $sort: { role: -1, _id: 1 } }, { $group: { _id: null, total: { $sum: 1 }, owners: { $sum: { $cond: [{ $eq: ['$role', 'shop_owner'] }, 1, 0] } }, primaryOwner: { $first: { displayName: '$displayName', email: '$emailNormalized' } } } }], as: 'members' } }, { $lookup: { from: 'customers', localField: '_id', foreignField: 'shopId', pipeline: [{ $count: 'count' }], as: 'customers' } }, { $lookup: { from: 'products', let: { shop: '$_id' }, pipeline: [{ $match: { $expr: { $eq: ['$shopId', '$$shop'] }, status: { $ne: 'archived' } } }, { $count: 'count' }], as: 'products' } }, { $project: { name: 1, slug: 1, status: 1, statusReason: 1, planCode: 1, storefrontVisible: 1, maintenanceMode: 1, createdAt: 1, updatedAt: 1, administrators: { $ifNull: [{ $arrayElemAt: ['$members.total', 0] }, 0] }, owners: { $ifNull: [{ $arrayElemAt: ['$members.owners', 0] }, 0] }, primaryOwner: { $arrayElemAt: ['$members.primaryOwner', 0] }, customers: { $ifNull: [{ $arrayElemAt: ['$customers.count', 0] }, 0] }, products: { $ifNull: [{ $arrayElemAt: ['$products.count', 0] }, 0] } } }];
    try { return page(await ShopModel.aggregate(pipeline), input.limit); } catch (error: unknown) {
      if (!input.search || !missingTextIndex(error)) throw error;
      const escaped = input.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const fallbackMatch = { ...match }; delete fallbackMatch.$text;
      pipeline[0] = { $match: { ...fallbackMatch, $or: [{ name: { $regex: `^${escaped}`, $options: 'i' } }, { slug: { $regex: `^${escaped}`, $options: 'i' } }] } };
      return page(await ShopModel.aggregate(pipeline), input.limit);
    }
  },
  async detail(identifier: string) {
    const shop = Types.ObjectId.isValid(identifier) ? await ShopModel.findById(identifier).select('-__v').lean() : await ShopModel.findOne({ slug: identifier.toLowerCase() }).select('-__v').lean(); if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND'); const shopId = shop._id;
    const [admins, invitations, customerCount, productCount, orderSummary, money, usage, plan, alerts] = await Promise.all([ShopMemberModel.find({ shopId }).select('emailNormalized displayName role status emailVerifiedAt lastLoginAt createdAt').sort({ _id: 1 }).limit(100).lean(), ShopInvitationModel.find({ shopId }).select('emailNormalized role status expiresAt createdAt').sort({ _id: -1 }).limit(100).lean(), CustomerModel.countDocuments({ shopId }), ProductModel.countDocuments({ shopId, status: { $ne: 'archived' } }), OrderModel.aggregate<{ totalOrders: number; grossOrderValuePaise: number }>([{ $match: { shopId } }, { $group: { _id: null, totalOrders: { $sum: 1 }, grossOrderValuePaise: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'expired']] }, 0, '$totalPaise'] } } } }]), financials(shopId), ShopUsageModel.findOne({ shopId }).lean(), PlanModel.findOne({ code: shop.planCode }).select('code name monthlyPricePaise limits features active').lean(), Promise.all([PaymentAttemptModel.countDocuments({ shopId, method: 'direct_upi', status: 'requires_review' }), ReconciliationExceptionModel.countDocuments({ shopId, status: { $in: ['open', 'retrying'] } }), ShipmentModel.countDocuments({ shopId, $or: [{ status: { $in: ['delivery_failed', 'pickup_failed'] } }, { 'retry.status': 'dead' }] }), ReturnRequestModel.countDocuments({ shopId, status: { $in: ['requested', 'under_review'] } })])]);
    return { shop, plan, usage, administrators: admins, invitations, counts: { customers: customerCount, products: productCount, ...(orderSummary[0] ?? { totalOrders: 0, grossOrderValuePaise: 0 }) }, customerPayments: money, alerts: { pendingDirectUpiVerification: alerts[0], openPaymentExceptions: alerts[1], shipmentExceptions: alerts[2], returnsAwaitingReview: alerts[3] } };
  },
  async analytics(shopId: string, input: DashboardRangeInput) { await ensureShop(shopId); const [overview, sales] = await Promise.all([dashboardService.overview(shopId), dashboardService.sales(shopId, input)]); return { overview, sales }; },
  async audit(shopId: string, input: { limit: number; cursor?: string | undefined }) { await ensureShop(shopId); const items = await AuditEventModel.find({ shopId: id(shopId), ...(input.cursor ? { _id: { $lt: id(input.cursor) } } : {}) }).select('actorId actorRole actorDomain action targetType targetId requestId metadata createdAt').sort({ _id: -1 }).limit(input.limit).lean(); return page(items, input.limit); },
  async admins(shopId: string, input: { limit: number; cursor?: string | undefined }) { await ensureShop(shopId); const members = await ShopMemberModel.find({ shopId: id(shopId), ...(input.cursor ? { _id: { $lt: id(input.cursor) } } : {}) }).select('emailNormalized displayName role status emailVerifiedAt lastLoginAt createdAt updatedAt').sort({ _id: -1 }).limit(input.limit).lean(); const invitations = await ShopInvitationModel.find({ shopId: id(shopId), status: 'pending' }).select('emailNormalized role status expiresAt createdAt').sort({ _id: -1 }).limit(100).lean(); return { ...page(members, input.limit), invitations }; },
  async setShopStatus(shopId: string, status: 'active' | 'suspended', reason: string | undefined, actor: AuthPrincipal, audit: AuditContext) { const shop = await ensureShop(shopId); if (shop.status === status) throw new AppError(409, `Shop is already ${status}`, 'SHOP_STATUS_UNCHANGED'); if (status === 'suspended' && shop.status === 'active') return shopService.transition(shopId, 'suspend', reason, actor, audit); if (status === 'active' && shop.status === 'pending') return shopService.transition(shopId, 'approve', reason, actor, audit); if (status === 'active' && shop.status === 'suspended') return shopService.transition(shopId, 'reactivate', reason, actor, audit); throw new AppError(409, `Cannot change shop from ${shop.status} to ${status}`, 'INVALID_SHOP_STATUS_TRANSITION'); },
  async setMemberPassword(
  shopId: string,
  memberId: string,
  password: string,
  actor: AuthPrincipal,
  audit: AuditContext
) {
  await ensureShop(shopId);

  const passwordHash = await hashPassword(password);
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const member = await ShopMemberModel.findOne({
        _id: memberId,
        shopId,
      }).session(session);

      if (!member) {
        throw new AppError(
          404,
          'Shop administrator not found',
          'MEMBER_NOT_FOUND'
        );
      }

      member.passwordHash = passwordHash;
      member.passwordChangedAt = new Date();

      await member.save({ session });

      await revokeAllIdentitySessions(
        {
          domain: 'shop_member',
          subjectId: memberId,
          shopId,
          reason: 'password_reset',
        },
        session
      );

      await recordAuditEvent(
        {
          ...audit,
          actor,
          shopId,
          action: 'platform.shop_member_password_reset',
          targetType: 'shop_member',
          targetId: memberId,
          metadata: {},
        },
        session
      );
    });

    return { message: 'Password changed successfully' };
  } finally {
    await session.endSession();
  }
},
  async setMemberStatus(shopId: string, memberId: string, status: 'active' | 'disabled', reason: string, actor: AuthPrincipal, audit: AuditContext) {
    await ensureShop(shopId); const session = await mongoose.startSession(); try { let result: InstanceType<typeof ShopMemberModel> | null = null; await session.withTransaction(async () => { const member = await ShopMemberModel.findOne({ _id: memberId, shopId }).session(session); if (!member) throw new AppError(404, 'Shop administrator not found', 'MEMBER_NOT_FOUND'); if (member.status === status) throw new AppError(409, `Administrator is already ${status}`, 'MEMBER_STATUS_UNCHANGED'); const previousStatus = member.status; member.status = status; await member.save({ session }); if (status === 'disabled') await revokeAllIdentitySessions({ domain: 'shop_member', subjectId: memberId, shopId, reason: 'platform_admin_disabled' }, session); await recordAuditEvent({ ...audit, actor, shopId, action: `platform.shop_member_${status}`, targetType: 'shop_member', targetId: memberId, metadata: { previousStatus, newStatus: status, reason } }, session); result = member; }); return result!.toObject(); } finally { await session.endSession(); }
  },
};
