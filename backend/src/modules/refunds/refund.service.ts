import { createHash } from 'node:crypto';
import mongoose, { Types, type ClientSession } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import type { GatewayProvider, ProviderRefundResult } from '../../integrations/payments/payment-provider.js';
import { cashfreeProvider } from '../../integrations/payments/cashfree.provider.js';
import { razorpayProvider } from '../../integrations/payments/razorpay.provider.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { OrderModel } from '../orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel } from '../payments/payment.model.js';
import { ReturnItemModel, ReturnRequestModel, ShopReturnSettingsModel } from '../returns/return.model.js';
import { RefundReconciliationExceptionModel, RefundRequestModel, RefundTransactionModel, RefundVerificationEventModel } from './refund.model.js';
import type { InitiateRefundInput, ManualRefundInput } from './refund.validation.js';

type Providers = { cashfree: GatewayProvider; razorpay: GatewayProvider };
function hash(value: unknown): string { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function duplicateKey(error: unknown): boolean { return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000; }
function resultStatus(provider: 'cashfree' | 'razorpay', status: string): 'pending' | 'succeeded' | 'failed' {
  const normalized = status.toLowerCase();
  if ((provider === 'cashfree' && ['success', 'completed'].includes(normalized)) || (provider === 'razorpay' && normalized === 'processed')) return 'succeeded';
  if (['failed', 'cancelled'].includes(normalized)) return 'failed';
  return 'pending';
}
async function successfulRefundTotal(orderId: Types.ObjectId, session?: ClientSession): Promise<number> {
  const result = await RefundRequestModel.aggregate<{ total: number }>([
    { $match: { orderId, status: { $in: ['pending', 'processing', 'succeeded', 'manual_review'] } } }, { $group: { _id: null, total: { $sum: '$amountPaise' } } },
  ]).session(session ?? null);
  return result[0]?.total ?? 0;
}
async function financialContext(shopId: string, returnRequestId: string, amountPaise: number, session: ClientSession) {
  const request = await ReturnRequestModel.findOne({ _id: returnRequestId, shopId, status: { $in: ['inspected', 'refund_pending', 'refunded'] } }).session(session);
  if (!request) throw new AppError(409, 'Inspected return request not found', 'RETURN_NOT_REFUNDABLE');
  const order = await OrderModel.findOne({ _id: request.orderId, shopId, paymentStatus: 'paid' }).session(session);
  if (!order) throw new AppError(409, 'Paid order not found', 'ORDER_NOT_REFUNDABLE');
  const attempt = await PaymentAttemptModel.findOne({ orderId: order._id, shopId, status: 'succeeded' }).session(session);
  if (!attempt) throw new AppError(409, 'Verified successful payment not found', 'CAPTURED_PAYMENT_NOT_FOUND');
  const payment = await PaymentTransactionModel.findOne({ attemptId: attempt._id, type: { $in: ['payment_success', 'manual_approval'] } }).session(session).lean();
  const captured = payment?.amountPaise ?? attempt.verifiedAmountPaise ?? 0;
  const alreadyRefunded = await successfulRefundTotal(order._id, session);
  const returnItems = await ReturnItemModel.find({ shopId, returnRequestId: request._id }).session(session).lean();
  const returnMaximum = returnItems.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0);
  const existingForReturn = await RefundRequestModel.aggregate<{ total: number }>([
    { $match: { shopId: order.shopId, returnRequestId: request._id, status: { $in: ['pending', 'processing', 'succeeded', 'manual_review'] } } },
    { $group: { _id: null, total: { $sum: '$amountPaise' } } },
  ]).session(session);
  if (amountPaise > returnMaximum - (existingForReturn[0]?.total ?? 0)) throw new AppError(409, 'Refund exceeds the remaining returned item value', 'REFUND_EXCEEDS_RETURN_VALUE');
  if (amountPaise > captured - alreadyRefunded) throw new AppError(409, 'Refund exceeds the remaining captured amount', 'REFUND_EXCEEDS_CAPTURED_AMOUNT');
  const revision = order.returnRevision;
  const claim = await OrderModel.updateOne({ _id: order._id, shopId, returnRevision: revision }, { $inc: { returnRevision: 1 } }, { session });
  if (!claim.modifiedCount) throw new AppError(409, 'Refund allocation changed; retry the request', 'REFUND_CONCURRENCY_CONFLICT');
  return { request, order, attempt };
}
async function appendResult(refundId: string, result: ProviderRefundResult, source: 'cashfree_api' | 'cashfree_reconciliation' | 'razorpay_api' | 'razorpay_reconciliation') {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const refund = await RefundRequestModel.findById(refundId).session(session);
      if (!refund) return;
      if (result.amountPaise !== refund.amountPaise || result.currency !== 'INR') {
        refund.status = 'manual_review'; refund.providerStatus = result.status; await refund.save({ session });
        await RefundReconciliationExceptionModel.create([{ shopId: refund.shopId, orderId: refund.orderId, refundRequestId: refund._id, type: 'amount_mismatch', details: { expectedAmountPaise: refund.amountPaise, actualAmountPaise: result.amountPaise, currency: result.currency } }], { session });
        await RefundVerificationEventModel.create([{ shopId: refund.shopId, orderId: refund.orderId, refundRequestId: refund._id, source, outcome: 'quarantined', reason: 'Provider refund amount or currency mismatch', evidenceHash: hash(result) }], { session });
        return;
      }
      const mapped = resultStatus(refund.provider as 'cashfree' | 'razorpay', result.status);
      const transactionType = mapped === 'succeeded' ? 'provider_succeeded' : mapped === 'failed' ? 'provider_failed' : 'provider_pending';
      await RefundTransactionModel.updateOne({ provider: refund.provider, providerTransactionId: result.providerRefundId, type: transactionType }, { $setOnInsert: { shopId: refund.shopId, orderId: refund.orderId, refundRequestId: refund._id, amountPaise: refund.amountPaise, currency: 'INR', evidenceHash: hash(result), occurredAt: result.occurredAt } }, { upsert: true, session });
      refund.providerRefundId = result.providerRefundId; refund.providerStatus = result.status; refund.status = mapped === 'succeeded' ? 'succeeded' : mapped === 'failed' ? 'failed' : 'processing';
      refund.nextReconciliationAt = mapped === 'pending' ? new Date(Date.now() + env.REFUND_RECONCILIATION_RETRY_MINUTES * 60_000) : null;
      if (mapped === 'succeeded') refund.completedAt = result.occurredAt;
      await refund.save({ session });
      await RefundVerificationEventModel.create([{ shopId: refund.shopId, orderId: refund.orderId, refundRequestId: refund._id, source, outcome: mapped === 'succeeded' ? 'accepted' : mapped === 'failed' ? 'rejected' : 'pending', reason: `Provider status: ${result.status}`, evidenceHash: hash(result) }], { session });
      const request = await ReturnRequestModel.findById(refund.returnRequestId).session(session);
      if (request) { request.refundStatus = mapped === 'succeeded' ? 'succeeded' : mapped === 'failed' ? 'failed' : 'processing'; if (mapped === 'succeeded') request.status = 'refunded'; await request.save({ session }); }
    });
  } finally { await session.endSession(); }
}

export function createRefundService(providers: Providers = { cashfree: cashfreeProvider, razorpay: razorpayProvider }) {
  return {
    async initiate(shopId: string, returnRequestId: string, input: InitiateRefundInput, actor: AuthPrincipal, audit: AuditContext) {
      const prior = await RefundRequestModel.findOne({ shopId, returnRequestId, idempotencyKey: input.idempotencyKey });
      if (prior) return prior;
      const session = await mongoose.startSession(); let refundId = '';
      try {
        await session.withTransaction(async () => {
          const settings = await ShopReturnSettingsModel.findOne({ shopId }).session(session).lean();
          if (env.GATEWAY_REFUNDS_ENABLED !== 'true' || !settings?.gatewayRefundsEnabled) throw new AppError(409, 'Gateway refunds are disabled pending platform and shop policy approval', 'GATEWAY_REFUNDS_DISABLED');
          const { request, order, attempt } = await financialContext(shopId, returnRequestId, input.amountPaise, session);
          if (attempt.provider === 'direct_upi') throw new AppError(409, 'Direct UPI refunds require manual evidence', 'MANUAL_REFUND_REQUIRED');
          if (!attempt.providerPaymentId || !attempt.providerOrderId) throw new AppError(409, 'Provider payment references are incomplete', 'REFUND_PROVIDER_REFERENCE_MISSING');
          const id = new Types.ObjectId(); refundId = String(id);
          await RefundRequestModel.create([{ _id: id, shopId, orderId: order._id, returnRequestId: request._id, customerId: request.customerId, paymentAttemptId: attempt._id, provider: attempt.provider, status: 'processing', amountPaise: input.amountPaise, idempotencyKey: input.idempotencyKey, nextReconciliationAt: new Date() }], { session });
          await RefundTransactionModel.create([{ shopId, orderId: order._id, refundRequestId: id, provider: attempt.provider, providerTransactionId: `request-${id}`, type: 'requested', amountPaise: input.amountPaise, currency: 'INR', evidenceHash: hash(input), occurredAt: new Date() }], { session });
          request.status = 'refund_pending'; request.refundStatus = 'processing'; await request.save({ session });
          await recordAuditEvent({ ...audit, actor, shopId, action: 'refund.initiated', targetType: 'refund_request', targetId: refundId, metadata: { amountPaise: input.amountPaise } }, session);
        });
      } catch (error) { if (duplicateKey(error)) return RefundRequestModel.findOne({ shopId, returnRequestId, idempotencyKey: input.idempotencyKey }); throw error; }
      finally { await session.endSession(); }
      const refund = await RefundRequestModel.findById(refundId).lean();
      const attempt = await PaymentAttemptModel.findById(refund!.paymentAttemptId).lean();
      const provider = providers[refund!.provider as 'cashfree' | 'razorpay'];
      if (!provider.createRefund) throw new AppError(503, 'Refund provider is not configured', 'REFUND_PROVIDER_NOT_CONFIGURED');
      try {
        const result = await provider.createRefund({ providerOrderId: attempt!.providerOrderId!, providerPaymentId: attempt!.providerPaymentId!, refundReference: `estore-refund-${refundId}`, amountPaise: refund!.amountPaise, currency: 'INR', note: `EStore return ${returnRequestId}` });
        await appendResult(refundId, result, refund!.provider === 'cashfree' ? 'cashfree_api' : 'razorpay_api');
      } catch (error) {
        await RefundRequestModel.updateOne({ _id: refundId }, { $set: { status: 'failed', failureCode: error instanceof AppError ? error.code : 'REFUND_PROVIDER_ERROR', failureMessage: error instanceof Error ? error.message.slice(0, 500) : 'Provider refund failed' } });
        await ReturnRequestModel.updateOne({ _id: refund!.returnRequestId, shopId, status: 'refund_pending' }, { $set: { status: 'inspected', refundStatus: 'failed' } });
        await RefundReconciliationExceptionModel.create({ shopId, orderId: refund!.orderId, refundRequestId: refundId, type: 'provider_error', details: { code: error instanceof AppError ? error.code : 'REFUND_PROVIDER_ERROR' } });
        throw error;
      }
      return RefundRequestModel.findById(refundId);
    },
    async recordManual(shopId: string, returnRequestId: string, input: ManualRefundInput, actor: AuthPrincipal, audit: AuditContext) {
      const prior = await RefundRequestModel.findOne({ shopId, returnRequestId, idempotencyKey: input.idempotencyKey }); if (prior) return prior;
      const session = await mongoose.startSession(); let refundId = '';
      try {
        await session.withTransaction(async () => {
          const { request, order, attempt } = await financialContext(shopId, returnRequestId, input.amountPaise, session);
          if (attempt.provider !== 'direct_upi') throw new AppError(409, 'Manual refund recording is only for Direct UPI', 'INVALID_MANUAL_REFUND_METHOD');
          const id = new Types.ObjectId(); refundId = String(id);
          await RefundRequestModel.create([{ _id: id, shopId, orderId: order._id, returnRequestId: request._id, customerId: request.customerId, paymentAttemptId: attempt._id, provider: 'direct_upi', status: 'succeeded', amountPaise: input.amountPaise, idempotencyKey: input.idempotencyKey, providerRefundId: input.reference, providerStatus: 'manually_verified', manualReference: input.reference, manualEvidenceReference: input.evidenceReference, verifierId: actor.subject, verifiedAt: new Date(), completedAt: new Date() }], { session });
          await RefundTransactionModel.create([{ shopId, orderId: order._id, refundRequestId: id, provider: 'direct_upi', providerTransactionId: input.reference, type: 'manual_succeeded', amountPaise: input.amountPaise, currency: 'INR', evidenceHash: hash({ reference: input.reference, evidence: input.evidenceReference }), occurredAt: new Date() }], { session });
          await RefundVerificationEventModel.create([{ shopId, orderId: order._id, refundRequestId: id, source: 'direct_upi_admin', outcome: 'accepted', reason: input.notes, actorId: actor.subject, evidenceHash: hash(input) }], { session });
          request.status = 'refunded'; request.refundStatus = 'succeeded'; await request.save({ session });
          await recordAuditEvent({ ...audit, actor, shopId, action: 'refund.manual_verified', targetType: 'refund_request', targetId: refundId, metadata: { amountPaise: input.amountPaise } }, session);
        });
        return RefundRequestModel.findById(refundId);
      } catch (error) { if (duplicateKey(error)) throw new AppError(409, 'Refund reference or idempotency key already exists', 'DUPLICATE_REFUND'); throw error; }
      finally { await session.endSession(); }
    },
    async forReturn(shopId: string, returnRequestId: string, customerId?: string) {
      if (customerId && !await ReturnRequestModel.exists({ _id: returnRequestId, shopId, customerId })) throw new AppError(404, 'Return request not found', 'RETURN_NOT_FOUND');
      return RefundRequestModel.find({ shopId, returnRequestId }).sort({ createdAt: -1 }).lean();
    },
    async history(shopId: string, limit = 20) { return RefundRequestModel.find({ shopId }).sort({ _id: -1 }).limit(limit).lean(); },
    async exceptions(shopId?: string, limit = 100) { return RefundReconciliationExceptionModel.find({ ...(shopId ? { shopId } : {}) }).sort({ _id: -1 }).limit(limit).lean(); },
    async audit(refundId: string) { return RefundVerificationEventModel.find({ refundRequestId: refundId }).sort({ createdAt: 1 }).lean(); },
  };
}

export const refundService = createRefundService();

export async function processRefundReconciliationBatch(providers: Providers = { cashfree: cashfreeProvider, razorpay: razorpayProvider }, limit = 50): Promise<number> {
  const pending = await RefundRequestModel.find({ provider: { $in: ['cashfree', 'razorpay'] }, status: 'processing', providerRefundId: { $type: 'string' }, nextReconciliationAt: { $lte: new Date() } }).sort({ nextReconciliationAt: 1, _id: 1 }).limit(limit).lean();
  let processed = 0;
  for (const refund of pending) {
    const provider = providers[refund.provider as 'cashfree' | 'razorpay'];
    const attempt = await PaymentAttemptModel.findById(refund.paymentAttemptId).lean();
    if (!provider.getRefund || !attempt?.providerOrderId) continue;
    try {
      const result = await provider.getRefund(attempt.providerOrderId, refund.providerRefundId!);
      await appendResult(String(refund._id), result, refund.provider === 'cashfree' ? 'cashfree_reconciliation' : 'razorpay_reconciliation'); processed += 1;
    } catch (error) {
      const attempts = refund.attempts + 1;
      await RefundRequestModel.updateOne({ _id: refund._id }, { $set: { attempts, nextReconciliationAt: new Date(Date.now() + Math.min(24 * 60, env.REFUND_RECONCILIATION_RETRY_MINUTES * 2 ** Math.min(attempts, 7)) * 60_000), failureCode: error instanceof AppError ? error.code : 'REFUND_RECONCILIATION_FAILED' } });
    }
  }
  return processed;
}
