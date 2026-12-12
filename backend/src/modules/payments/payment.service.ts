import { createHash } from 'node:crypto';
import mongoose, { Types, type ClientSession } from 'mongoose';
import QRCode from 'qrcode';
import { AppError } from '../../common/errors/app-error.js';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/security/opaque-token.js';
import { env } from '../../config/env.js';
import { imageProvider } from '../../integrations/media/image.provider.js';
import { cashfreeProvider, verifyCashfreeWebhook } from '../../integrations/payments/cashfree.provider.js';
import type { GatewayProvider } from '../../integrations/payments/payment-provider.js';
import { razorpayProvider, verifyRazorpayWebhook } from '../../integrations/payments/razorpay.provider.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CustomerModel } from '../customers/customer.model.js';
import { OrderModel } from '../orders/order.model.js';
import { finalizeOrderReservationsInSession } from '../orders/order.service.js';
import {
  PaymentAttemptModel, PaymentTransactionModel, PaymentVerificationEventModel,
  ProviderWebhookEventModel, ReconciliationExceptionModel, ShopPaymentSettingsModel,
} from './payment.model.js';
import type { ApproveManualInput, PaymentSettingsInput, ProofSubmissionInput } from './payment.validation.js';

interface PaymentProviders { cashfree: GatewayProvider; razorpay: GatewayProvider }
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const duplicateKey = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
const duplicateIndex = (error: unknown, indexName: string) => typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' && error.message.includes(indexName);
const attemptProvider = (method: 'cashfree_upi' | 'direct_upi' | 'razorpay') => method === 'cashfree_upi' ? 'cashfree' : method;
const providerReference = (attemptId: Types.ObjectId) => `estore_${attemptId.toString()}`;
function providerIdempotencyKey(attemptId: Types.ObjectId): string {
  const hex = digest(attemptId.toString()).slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = '8';
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20).join('')}`;
}

async function getSettings(shopId: string) {
  return ShopPaymentSettingsModel.findOneAndUpdate(
    { shopId }, { $setOnInsert: { shopId } }, { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function createException(input: {
  shopId?: string; orderId?: string; attemptId?: string; type: string; details: Record<string, unknown>;
}, session?: ClientSession) {
  const data = { ...input, nextRetryAt: new Date(Date.now() + env.PAYMENT_RECONCILIATION_RETRY_MINUTES * 60_000) };
  return ReconciliationExceptionModel.create([data], session ? { session } : undefined);
}

async function verification(input: {
  shopId?: string; orderId?: string; attemptId?: string; source: string; outcome: string; reason: string;
  actorId?: string; evidenceHash: string;
}, session?: ClientSession) {
  return PaymentVerificationEventModel.create([input], session ? { session } : undefined);
}

async function applySuccessfulPayment(input: {
  attemptId: string; providerPaymentId: string; amountPaise: number; currency: string;
  source: 'cashfree_webhook' | 'cashfree_reconciliation' | 'direct_upi_admin' | 'razorpay_webhook' | 'razorpay_reconciliation';
  evidenceHash: string; occurredAt: Date; actor?: AuthPrincipal; audit: AuditContext;
  manualEvidence?: { verifiedAmountPaise: number; verifiedRecipient: string; verifierId: string; verifiedAt: Date; notes: string };
}): Promise<'succeeded' | 'manual_resolution' | 'duplicate'> {
  const session = await mongoose.startSession();
  try {
    let outcome: 'succeeded' | 'manual_resolution' | 'duplicate' = 'succeeded';
    await session.withTransaction(async () => {
      const attempt = await PaymentAttemptModel.findById(input.attemptId).session(session);
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      if (attempt.status === 'succeeded' && attempt.providerPaymentId === input.providerPaymentId) { outcome = 'duplicate'; return; }
      if (attempt.status === 'succeeded') {
        await createException({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, type: 'provider_reference_mismatch', details: { existing: attempt.providerPaymentId, received: input.providerPaymentId } }, session);
        outcome = 'manual_resolution';
        return;
      }
      if (input.amountPaise !== attempt.amountPaise || input.currency !== attempt.currency) {
        attempt.status = 'manual_resolution';
        await attempt.save({ session });
        await createException({
          shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id,
          type: input.currency !== attempt.currency ? 'currency_mismatch' : 'amount_mismatch',
          details: { expectedAmountPaise: attempt.amountPaise, receivedAmountPaise: input.amountPaise, expectedCurrency: attempt.currency, receivedCurrency: input.currency },
        }, session);
        await verification({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, source: input.source, outcome: 'quarantined', reason: 'Provider amount or currency mismatch', ...(input.actor ? { actorId: input.actor.subject } : {}), evidenceHash: input.evidenceHash }, session);
        outcome = 'manual_resolution';
        return;
      }
      await PaymentTransactionModel.create([{
        shopId: attempt.shopId, orderId: attempt.orderId, attemptId: attempt._id, provider: attempt.provider,
        providerTransactionId: input.providerPaymentId, type: input.source === 'direct_upi_admin' ? 'manual_approval' : 'payment_success',
        amountPaise: input.amountPaise, currency: input.currency, evidenceHash: input.evidenceHash, occurredAt: input.occurredAt,
      }], { session });
      if (input.manualEvidence) {
        attempt.verifiedAmountPaise = input.manualEvidence.verifiedAmountPaise;
        attempt.verifiedRecipient = input.manualEvidence.verifiedRecipient;
        attempt.verifierId = new Types.ObjectId(input.manualEvidence.verifierId);
        attempt.verifiedAt = input.manualEvidence.verifiedAt;
        attempt.verificationNotes = input.manualEvidence.notes;
      }
      attempt.providerPaymentId = input.providerPaymentId;
      attempt.status = 'succeeded';
      await attempt.save({ session });
      const finalization = await finalizeOrderReservationsInSession(String(attempt.shopId), String(attempt.orderId), input.audit, session);
      if (finalization === 'unavailable') {
        await OrderModel.updateOne({ _id: attempt.orderId, shopId: attempt.shopId }, { $set: { paymentStatus: 'paid' } }, { session });
        await createException({
          shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id,
          type: 'paid_but_unfulfillable', details: { providerPaymentId: input.providerPaymentId, reason: 'Reservation was no longer active' },
        }, session);
        outcome = 'manual_resolution';
      }
      await verification({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, source: input.source, outcome: 'accepted', reason: finalization === 'unavailable' ? 'Payment verified; fulfillment requires manual resolution' : 'Payment and inventory verified', ...(input.actor ? { actorId: input.actor.subject } : {}), evidenceHash: input.evidenceHash }, session);
      await recordAuditEvent({ ...input.audit, actor: input.actor, shopId: String(attempt.shopId), action: 'payment.verified', targetType: 'payment_attempt', targetId: attempt.id, metadata: { method: attempt.method, fulfillmentResolved: finalization !== 'unavailable' } }, session);
    });
    return outcome;
  } catch (error) {
    if (duplicateKey(error) && !duplicateIndex(error, 'unique_successful_direct_upi_reference')) return 'duplicate';
    throw error;
  } finally { await session.endSession(); }
}

async function quarantineAttempt(attemptId: string, type: 'amount_mismatch' | 'currency_mismatch' | 'provider_reference_mismatch', details: Record<string, unknown>, source: 'cashfree_webhook' | 'cashfree_reconciliation', evidenceHash: string): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const attempt = await PaymentAttemptModel.findById(attemptId).session(session);
      if (!attempt || attempt.status === 'succeeded') return;
      attempt.status = 'manual_resolution';
      await attempt.save({ session });
      await createException({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, type, details }, session);
      await verification({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, source, outcome: 'quarantined', reason: 'Provider order evidence did not match the expected payment', evidenceHash }, session);
    });
  } finally { await session.endSession(); }
}

const cashfreeEventSchema = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') throw new AppError(400, 'Invalid webhook payload', 'INVALID_WEBHOOK_PAYLOAD');
  const root = payload as Record<string, unknown>;
  const data = root.data as Record<string, unknown> | undefined;
  const order = data?.order as Record<string, unknown> | undefined;
  const payment = data?.payment as Record<string, unknown> | undefined;
  if (!order || !payment || typeof root.type !== 'string') throw new AppError(400, 'Invalid webhook payload', 'INVALID_WEBHOOK_PAYLOAD');
  return {
    type: root.type, eventTime: typeof root.event_time === 'string' ? new Date(root.event_time) : new Date(),
    providerOrderId: String(order.order_id ?? ''), orderAmountPaise: Math.round(Number(order.order_amount) * 100),
    orderCurrency: String(order.order_currency ?? ''), providerPaymentId: String(payment.cf_payment_id ?? ''),
    paymentStatus: String(payment.payment_status ?? ''), paymentAmountPaise: Math.round(Number(payment.payment_amount) * 100),
    paymentCurrency: String(payment.payment_currency ?? ''),
  };
};

export function createPaymentService(providers: PaymentProviders = { cashfree: cashfreeProvider, razorpay: razorpayProvider }) {
  return {
    async settings(shopId: string) { return getSettings(shopId); },
    async updateSettings(shopId: string, input: PaymentSettingsInput, actor: AuthPrincipal, audit: AuditContext) {
      const current = await getSettings(shopId);
      if ((input.directUpiEnabled ?? current.directUpiEnabled) && !(input.directUpiId ?? current.directUpiId) ) throw new AppError(400, 'UPI ID is required when Direct UPI is enabled', 'UPI_SETTINGS_INCOMPLETE');
      if ((input.directUpiEnabled ?? current.directUpiEnabled) && !(input.directUpiPayeeName ?? current.directUpiPayeeName)) throw new AppError(400, 'Payee name is required when Direct UPI is enabled', 'UPI_SETTINGS_INCOMPLETE');
      Object.assign(current, input);
      await current.save();
      await recordAuditEvent({ ...audit, actor, shopId, action: 'payment.settings_updated', targetType: 'shop_payment_settings', targetId: current.id });
      return current;
    },
    async methods(shopId: string) {
      const settings = await getSettings(shopId);
      return [
        { method: 'cashfree_upi', available: settings.cashfreeUpiEnabled && env.CASHFREE_ENABLED === 'true', reason: env.CASHFREE_ENABLED === 'true' ? undefined : 'platform_not_configured' },
        { method: 'direct_upi', available: settings.directUpiEnabled && Boolean(settings.directUpiId), reason: settings.directUpiEnabled ? undefined : 'shop_disabled' },
        { method: 'razorpay', available: settings.razorpayEnabled && env.RAZORPAY_ENABLED === 'true', reason: env.RAZORPAY_ENABLED === 'true' ? undefined : 'platform_disabled' },
      ];
    },
    async initiate(shopId: string, customerId: string, orderId: string, method: 'cashfree_upi' | 'direct_upi' | 'razorpay', key: string, actor: AuthPrincipal, audit: AuditContext) {
      const order = await OrderModel.findOne({ _id: orderId, shopId, customerId });
      if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
      if (order.paymentStatus === 'paid') throw new AppError(409, 'Order is already paid', 'ORDER_ALREADY_PAID');
      if (!['pending_payment', 'payment_review'].includes(order.status)) throw new AppError(409, 'Order is not payable', 'ORDER_NOT_PAYABLE');
      if (order.paymentMethod !== method) throw new AppError(409, 'Payment method does not match checkout', 'PAYMENT_METHOD_MISMATCH');
      const existing = await PaymentAttemptModel.findOne({ shopId, customerId, orderId, idempotencyKey: key }).select('+paymentSessionId');
      if (existing) {
  if (existing.method !== method) {
    throw new AppError(
      409,
      'Idempotency key conflict',
      'IDEMPOTENCY_KEY_CONFLICT'
    );
  }

  if (existing.status === 'initiating') {
    throw new AppError(
      409,
      'Payment initiation is still in progress.',
      'PAYMENT_INITIATION_IN_PROGRESS'
    );
  }

  if (
    existing.status === 'failed' ||
    existing.status === 'rejected' ||
    existing.status === 'manual_resolution'
  ) {
    throw new AppError(
      409,
      'This payment attempt cannot be resumed. Please check your order status.',
      'PAYMENT_ATTEMPT_NOT_RESUMABLE'
    );
  }
        if (
  existing.method === 'cashfree_upi' &&
  existing.status === 'pending' &&
  existing.paymentSessionId
) {
  return {
    attempt: existing,
    paymentSessionId: existing.paymentSessionId,
    widget: {
      provider: 'cashfree',
      mode:
        env.CASHFREE_ENVIRONMENT === 'production'
          ? 'production'
          : 'sandbox',
    },
  };
}

if (
  existing.method === 'razorpay' &&
  existing.status === 'pending' &&
  existing.providerOrderId
) {
  const customer = await CustomerModel.findOne({
    _id: customerId,
    shopId,
  }).lean();

  if (!customer) {
    throw new AppError(
      404,
      'Customer not found',
      'CUSTOMER_NOT_FOUND'
    );
  }

  return {
    attempt: existing,
    paymentSessionId: existing.paymentSessionId,
    widget: {
      provider: 'razorpay',
      keyId: env.RAZORPAY_KEY_ID,
      orderId: existing.providerOrderId,
      amountPaise: existing.amountPaise,
      currency: 'INR',
      name: customer.displayName,
      email: customer.emailNormalized,
      phone: order.deliveryAddress.phone,
    },
  };
}
        const upiUri = existing.upiSnapshot?.upiUri;

return {
  attempt: existing,
  paymentSessionId: existing.paymentSessionId,
  upiUri,
  ...(existing.method === 'direct_upi' && upiUri
    ? {
        qrDataUrl: await QRCode.toDataURL(upiUri, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 320,
        }),
      }
    : {}),
};
      }
      const settings = await getSettings(shopId);
      if (method === 'cashfree_upi' && (!settings.cashfreeUpiEnabled || env.CASHFREE_ENABLED !== 'true')) throw new AppError(503, 'Cashfree UPI is unavailable', 'PAYMENT_METHOD_DISABLED');
      if (method === 'razorpay' && (!settings.razorpayEnabled || env.RAZORPAY_ENABLED !== 'true')) throw new AppError(503, 'Razorpay is unavailable', 'PAYMENT_METHOD_DISABLED');
      if (method === 'direct_upi' && (!settings.directUpiEnabled || !settings.directUpiId || !settings.directUpiPayeeName)) throw new AppError(503, 'Direct UPI is unavailable', 'PAYMENT_METHOD_DISABLED');
      const attemptId = new Types.ObjectId();
      const providerOrderId = method === 'direct_upi' ? undefined : providerReference(attemptId);
      const attempt = await PaymentAttemptModel.create({
        _id: attemptId, shopId, customerId, orderId, method, provider: attemptProvider(method), status: 'initiating',
        amountPaise: order.totalPaise, currency: 'INR', idempotencyKey: key, providerOrderId,
      });
      if (method === 'direct_upi') {
        const configuredUpiId = settings.directUpiId!;
        const configuredPayeeName = settings.directUpiPayeeName!;
        const params = new URLSearchParams({ pa: configuredUpiId, pn: configuredPayeeName, am: (order.totalPaise / 100).toFixed(2), cu: 'INR', tn: `Order ${order.orderNumber}` });
        const upiUri = `upi://pay?${params.toString()}`;
        attempt.upiSnapshot = { upiId: configuredUpiId, payeeName: configuredPayeeName, upiUri };
        attempt.status = 'pending';
        await attempt.save();
        await OrderModel.updateOne({ _id: order._id }, { $set: { paymentAttemptReference: attempt.id } });
        return { attempt, upiUri, qrDataUrl: await QRCode.toDataURL(upiUri, { errorCorrectionLevel: 'M', margin: 1, width: 320 }) };
      }
      const customer = await CustomerModel.findOne({ _id: customerId, shopId }).lean();
      if (!customer) throw new AppError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
      try {
        const result = await providers[method === 'cashfree_upi' ? 'cashfree' : 'razorpay'].createOrder({
          providerOrderId: providerOrderId!, amountPaise: order.totalPaise, currency: 'INR', idempotencyKey: providerIdempotencyKey(attemptId),
          customer: { id: customerId, name: customer.displayName, email: customer.emailNormalized, phone: order.deliveryAddress.phone },
        });
        if ((method === 'cashfree_upi' && result.providerOrderId !== providerOrderId) || result.amountPaise !== order.totalPaise || result.currency !== 'INR') {
          attempt.status = 'manual_resolution';
          await attempt.save();
          await createException({ shopId, orderId, attemptId: attempt.id, type: 'provider_reference_mismatch', details: { expectedOrderId: providerOrderId, receivedOrderId: result.providerOrderId, expectedAmountPaise: order.totalPaise, receivedAmountPaise: result.amountPaise, currency: result.currency } });
          throw new AppError(502, 'Provider response did not match the order', 'PROVIDER_RECONCILIATION_MISMATCH');
        }
        if (method === 'razorpay') attempt.providerOrderId = result.providerOrderId;
        attempt.paymentSessionId = result.paymentSessionId;
        attempt.status = 'pending';
        await attempt.save();
        await OrderModel.updateOne({ _id: order._id }, { $set: { paymentAttemptReference: attempt.id } });
        await recordAuditEvent({ ...audit, actor, shopId, action: 'payment.initiated', targetType: 'payment_attempt', targetId: attempt.id, metadata: { method } });
        return { attempt, paymentSessionId: result.paymentSessionId, widget: method === 'cashfree_upi'
          ? { provider: 'cashfree', mode: env.CASHFREE_ENVIRONMENT === 'production' ? 'production' : 'sandbox' }
          : { provider: 'razorpay', keyId: env.RAZORPAY_KEY_ID, orderId: result.providerOrderId, amountPaise: order.totalPaise, currency: 'INR', name: customer.displayName, email: customer.emailNormalized, phone: order.deliveryAddress.phone } };
      } catch (error) {
        if (attempt.status !== 'manual_resolution') await PaymentAttemptModel.updateOne({ _id: attempt._id }, { $set: { status: 'failed', failureCode: 'PROVIDER_ERROR', failureMessage: 'Payment provider request failed' } });
        throw error;
      }
    },
    async status(shopId: string, customerId: string, attemptId: string) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, customerId }).lean();
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      return attempt;
    },
    async authorizeProof(shopId: string, customerId: string, attemptId: string) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, customerId, method: 'direct_upi', status: { $in: ['pending', 'requires_review'] } });
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      const rawToken = generateOpaqueToken();
      const publicId = `payment-proof/${shopId}/${attempt.id}/${new Types.ObjectId()}`;
      attempt.proofProviderPublicId = publicId;
      attempt.proofUploadTokenHash = hashOpaqueToken(rawToken);
      await attempt.save();
      return { uploadToken: rawToken, provider: await imageProvider.authorize(publicId) };
    },
    async submitProof(shopId: string, customerId: string, attemptId: string, input: ProofSubmissionInput, actor: AuthPrincipal, audit: AuditContext) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, customerId, method: 'direct_upi', status: { $in: ['pending', 'requires_review'] } }).select('+proofUploadTokenHash +proofDeliveryUrl');
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      if (input.screenshot) {
        if (!attempt.proofProviderPublicId || attempt.proofUploadTokenHash !== hashOpaqueToken(input.screenshot.uploadToken)) throw new AppError(400, 'Invalid proof upload token', 'INVALID_PAYMENT_PROOF_TOKEN');
        const info = await imageProvider.inspect(attempt.proofProviderPublicId, input.screenshot.contentBase64 ? Buffer.from(input.screenshot.contentBase64, 'base64') : undefined, input.screenshot.mimeType);
        attempt.proofDeliveryUrl = info.deliveryUrl; attempt.proofMimeType = info.mimeType; attempt.proofBytes = info.bytes; attempt.proofUploadTokenHash = null;
      }
      if (input.utr) {
        const duplicate = await PaymentAttemptModel.findOne({ _id: { $ne: attempt._id }, shopId, manualUtr: input.utr }).lean();
        if (duplicate) await createException({ shopId, orderId: String(attempt.orderId), attemptId: attempt.id, type: 'duplicate_manual_reference', details: { utr: input.utr, otherAttemptId: String(duplicate._id) } });
        attempt.manualUtr = input.utr;
      }
      attempt.status = 'requires_review'; attempt.proofSubmittedAt = new Date();
      await attempt.save();
      await OrderModel.updateOne({ _id: attempt.orderId, status: 'pending_payment' }, { $set: { status: 'payment_review', paymentStatus: 'pending_review' } });
      await recordAuditEvent({ ...audit, actor, shopId, action: 'payment.proof_submitted', targetType: 'payment_attempt', targetId: attempt.id });
      return { id: attempt.id, status: attempt.status, proofSubmittedAt: attempt.proofSubmittedAt };
    },
    async queue(shopId: string, limit = 20) { return PaymentAttemptModel.find({ shopId, method: 'direct_upi', status: 'requires_review' }).sort({ proofSubmittedAt: 1 }).limit(limit).lean(); },
    async evidence(shopId: string, attemptId: string) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, method: 'direct_upi' }).select('+proofDeliveryUrl').lean();
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      return { id: String(attempt._id), utr: attempt.manualUtr, proofDeliveryUrl: attempt.proofDeliveryUrl, proofMimeType: attempt.proofMimeType, proofBytes: attempt.proofBytes, upiSnapshot: attempt.upiSnapshot, amountPaise: attempt.amountPaise };
    },
    async approve(shopId: string, attemptId: string, input: ApproveManualInput, actor: AuthPrincipal, audit: AuditContext) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, method: 'direct_upi' });
      if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      if (attempt.status === 'succeeded') return attempt;
      if (attempt.status !== 'requires_review') throw new AppError(409, 'Payment is not awaiting review', 'PAYMENT_NOT_REVIEWABLE');
      if (input.verifiedAmountPaise !== attempt.amountPaise || input.verifiedRecipient !== attempt.upiSnapshot?.upiId) {
        attempt.status = 'manual_resolution'; await attempt.save();
        await createException({ shopId, orderId: String(attempt.orderId), attemptId: attempt.id, type: input.verifiedAmountPaise !== attempt.amountPaise ? 'amount_mismatch' : 'provider_reference_mismatch', details: { expectedAmountPaise: attempt.amountPaise, verifiedAmountPaise: input.verifiedAmountPaise, expectedRecipient: attempt.upiSnapshot?.upiId, verifiedRecipient: input.verifiedRecipient } });
        throw new AppError(409, 'Verified bank evidence does not match the order', 'PAYMENT_EVIDENCE_MISMATCH');
      }
      if (attempt.manualUtr && await PaymentAttemptModel.exists({ _id: { $ne: attempt._id }, shopId, manualUtr: attempt.manualUtr, status: 'succeeded' })) {
        attempt.status = 'manual_resolution'; await attempt.save();
        await createException({ shopId, orderId: String(attempt.orderId), attemptId: attempt.id, type: 'duplicate_manual_reference', details: { utr: attempt.manualUtr } });
        throw new AppError(409, 'UTR requires duplicate-reference investigation', 'DUPLICATE_PAYMENT_REFERENCE');
      }
      const verifiedAt = new Date();
      try {
        await applySuccessfulPayment({
          attemptId: attempt.id, providerPaymentId: `manual:${attempt.id}`, amountPaise: input.verifiedAmountPaise,
          currency: 'INR', source: 'direct_upi_admin', evidenceHash: digest(`${attempt.manualUtr ?? ''}:${input.notes}`),
          occurredAt: verifiedAt, actor, audit,
          manualEvidence: { verifiedAmountPaise: input.verifiedAmountPaise, verifiedRecipient: input.verifiedRecipient, verifierId: actor.subject, verifiedAt, notes: input.notes },
        });
      } catch (error: unknown) {
        if (!attempt.manualUtr || !duplicateKey(error)) throw error;
        await PaymentAttemptModel.updateOne({ _id: attempt._id, status: 'requires_review' }, { $set: { status: 'manual_resolution' } });
        await createException({ shopId, orderId: String(attempt.orderId), attemptId: attempt.id, type: 'duplicate_manual_reference', details: { utr: attempt.manualUtr } });
        throw new AppError(409, 'UTR requires duplicate-reference investigation', 'DUPLICATE_PAYMENT_REFERENCE');
      }
      return PaymentAttemptModel.findById(attempt.id);
    },
    async reject(shopId: string, attemptId: string, notes: string, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        let result: InstanceType<typeof PaymentAttemptModel> | undefined;
        await session.withTransaction(async () => {
          const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, shopId, method: 'direct_upi' }).session(session);
          if (!attempt) throw new AppError(404, 'Payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
          if (attempt.status === 'rejected') { result = attempt; return; }
          if (attempt.status !== 'requires_review') throw new AppError(409, 'Payment is not awaiting review', 'PAYMENT_NOT_REVIEWABLE');
          attempt.status = 'rejected'; attempt.verifierId = new Types.ObjectId(actor.subject); attempt.verifiedAt = new Date(); attempt.verificationNotes = notes;
          await attempt.save({ session });
          await PaymentTransactionModel.create([{ shopId, orderId: attempt.orderId, attemptId: attempt._id, provider: 'direct_upi', providerTransactionId: `manual:${attempt.id}`, type: 'manual_rejection', amountPaise: attempt.amountPaise, currency: 'INR', evidenceHash: digest(notes), occurredAt: new Date() }], { session });
          await verification({ shopId, orderId: String(attempt.orderId), attemptId: attempt.id, source: 'direct_upi_admin', outcome: 'rejected', reason: notes, actorId: actor.subject, evidenceHash: digest(notes) }, session);
          await recordAuditEvent({ ...audit, actor, shopId, action: 'payment.manual_rejected', targetType: 'payment_attempt', targetId: attempt.id }, session);
          result = attempt;
        });
        return result!;
      } finally { await session.endSession(); }
    },
    async transactions(shopId: string, limit = 20) { return PaymentTransactionModel.find({ shopId }).sort({ createdAt: -1 }).limit(limit).lean(); },
    async exceptions(shopId?: string, limit = 50) { return ReconciliationExceptionModel.find({ ...(shopId ? { shopId } : {}) }).sort({ createdAt: -1 }).limit(limit).lean(); },
    async resolveException(shopId: string | undefined, exceptionId: string, note: string, actor: AuthPrincipal, audit: AuditContext) {
      const session = await mongoose.startSession();
      try {
        let result: InstanceType<typeof ReconciliationExceptionModel> | undefined;
        await session.withTransaction(async () => {
          const exception = await ReconciliationExceptionModel.findOne({ _id: exceptionId, ...(shopId ? { shopId } : {}) }).session(session);
          if (!exception) throw new AppError(404, 'Reconciliation exception not found', 'PAYMENT_EXCEPTION_NOT_FOUND');
          if (exception.status !== 'resolved') {
            exception.status = 'resolved'; exception.resolvedAt = new Date(); exception.resolutionNote = note;
            await exception.save({ session });
            await recordAuditEvent({ ...audit, actor, ...(exception.shopId || shopId ? { shopId: String(exception.shopId ?? shopId) } : {}), action: 'payment.exception_resolved', targetType: 'reconciliation_exception', targetId: exception.id }, session);
          }
          result = exception;
        });
        return result!;
      } finally { await session.endSession(); }
    },

    async cashfreeWebhook(rawBody: Buffer, timestamp: string, signature: string) {
      if (!verifyCashfreeWebhook(rawBody, timestamp, signature)) throw new AppError(401, 'Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
      if (Math.abs(Date.now() - Number(timestamp)) > env.CASHFREE_WEBHOOK_TOLERANCE_SECONDS * 1000) throw new AppError(401, 'Webhook timestamp is outside the accepted window', 'STALE_WEBHOOK');
      let payload: unknown;
      try { payload = JSON.parse(rawBody.toString('utf8')); } catch { throw new AppError(400, 'Invalid webhook JSON', 'INVALID_WEBHOOK_PAYLOAD'); }
      const event = cashfreeEventSchema(payload);
      const eventId = event.providerPaymentId || digest(rawBody);
      let inbox;
      try {
        inbox = await ProviderWebhookEventModel.create({ provider: 'cashfree', eventId, eventType: event.type, payloadHash: digest(rawBody), signatureHash: digest(signature), occurredAt: event.eventTime, evidence: event });
      } catch (error) {
        if (duplicateKey(error)) return { duplicate: true };
        throw error;
      }
      const attempt = await PaymentAttemptModel.findOne({ provider: 'cashfree', providerOrderId: event.providerOrderId });
      if (!attempt) { inbox.status = 'ignored'; inbox.lastError = 'Unknown provider order'; await inbox.save(); return { ignored: true }; }
      inbox.shopId = attempt.shopId; inbox.paymentAttemptId = attempt._id;
      await inbox.save();
      if (event.orderAmountPaise !== attempt.amountPaise || event.orderCurrency !== attempt.currency || event.paymentAmountPaise !== attempt.amountPaise || event.paymentCurrency !== attempt.currency) {
        await quarantineAttempt(
          attempt.id,
          event.orderCurrency !== attempt.currency || event.paymentCurrency !== attempt.currency ? 'currency_mismatch' : 'amount_mismatch',
          { expectedAmountPaise: attempt.amountPaise, orderAmountPaise: event.orderAmountPaise, paymentAmountPaise: event.paymentAmountPaise, expectedCurrency: attempt.currency, orderCurrency: event.orderCurrency, paymentCurrency: event.paymentCurrency },
          'cashfree_webhook', digest(rawBody),
        );
        inbox.status = 'processed'; await inbox.save(); return { quarantined: true };
      }
      if (event.paymentStatus !== 'SUCCESS') {
        if (attempt.status !== 'succeeded') { attempt.status = event.paymentStatus === 'FAILED' ? 'failed' : 'pending'; await attempt.save(); }
        if (event.paymentStatus === 'FAILED') {
          try {
            await PaymentTransactionModel.create({ shopId: attempt.shopId, orderId: attempt.orderId, attemptId: attempt._id, provider: 'cashfree', providerTransactionId: event.providerPaymentId, type: 'payment_failure', amountPaise: event.paymentAmountPaise, currency: event.paymentCurrency, evidenceHash: digest(rawBody), occurredAt: event.eventTime });
          } catch (error) { if (!duplicateKey(error)) throw error; }
        }
        await verification({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: attempt.id, source: 'cashfree_webhook', outcome: 'ignored', reason: `Non-final Cashfree status: ${event.paymentStatus}`, evidenceHash: digest(rawBody) });
        inbox.status = 'ignored'; await inbox.save(); return { ignored: true };
      }
      const result = await applySuccessfulPayment({ attemptId: attempt.id, providerPaymentId: event.providerPaymentId, amountPaise: event.paymentAmountPaise, currency: event.paymentCurrency, source: 'cashfree_webhook', evidenceHash: digest(rawBody), occurredAt: event.eventTime, audit: { requestId: `cashfree:${eventId}`, shopId: String(attempt.shopId) } });
      inbox.status = 'processed'; await inbox.save(); return { result };
    },

    async reconcileCashfree(attemptId: string) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, provider: 'cashfree' });
      if (!attempt?.providerOrderId) throw new AppError(404, 'Cashfree payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      const payments = await providers.cashfree.getPayments(attempt.providerOrderId);
      const successful = payments.find((payment) => payment.status === 'SUCCESS');
      if (!successful) return { reconciled: false };
      const result = await applySuccessfulPayment({ attemptId: attempt.id, providerPaymentId: successful.providerPaymentId, amountPaise: successful.amountPaise, currency: successful.currency, source: 'cashfree_reconciliation', evidenceHash: digest(JSON.stringify(successful)), occurredAt: successful.occurredAt, audit: { requestId: `cashfree-reconcile:${attempt.id}`, shopId: String(attempt.shopId) } });
      await ReconciliationExceptionModel.updateMany({ attemptId: attempt._id, type: 'provider_error', status: { $in: ['open', 'retrying'] } }, { $set: { status: 'resolved', resolvedAt: new Date(), resolutionNote: 'Provider status reconciliation succeeded' } });
      return { reconciled: true, result };
    },
    async reconcileRazorpay(attemptId: string) {
      const attempt = await PaymentAttemptModel.findOne({ _id: attemptId, provider: 'razorpay' });
      if (!attempt?.providerOrderId) throw new AppError(404, 'Razorpay payment attempt not found', 'PAYMENT_ATTEMPT_NOT_FOUND');
      const payments = await providers.razorpay.getPayments(attempt.providerOrderId);
      const captured = payments.find((payment) => payment.status === 'captured');
      if (!captured) return { reconciled: false };
      const result = await applySuccessfulPayment({ attemptId: attempt.id, providerPaymentId: captured.providerPaymentId, amountPaise: captured.amountPaise, currency: captured.currency, source: 'razorpay_reconciliation', evidenceHash: digest(JSON.stringify(captured)), occurredAt: captured.occurredAt, audit: { requestId: `razorpay-reconcile:${attempt.id}`, shopId: String(attempt.shopId) } });
      await ReconciliationExceptionModel.updateMany({ attemptId: attempt._id, type: 'provider_error', status: { $in: ['open', 'retrying'] } }, { $set: { status: 'resolved', resolvedAt: new Date(), resolutionNote: 'Provider status reconciliation succeeded' } });
      return { reconciled: true, result };
    },

    async razorpayWebhook(rawBody: Buffer, signature: string, eventId: string) {
      if (env.RAZORPAY_ENABLED !== 'true') throw new AppError(503, 'Razorpay is disabled', 'PAYMENT_METHOD_DISABLED');
      if (!verifyRazorpayWebhook(rawBody, signature)) throw new AppError(401, 'Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
      let payload: unknown;
      try { payload = JSON.parse(rawBody.toString('utf8')); } catch { throw new AppError(400, 'Invalid webhook JSON', 'INVALID_WEBHOOK_PAYLOAD'); }
      const root = payload as Record<string, unknown>;
      const payment = (((root.payload as Record<string, unknown>)?.payment as Record<string, unknown>)?.entity ?? {}) as Record<string, unknown>;
      const type = String(root.event ?? 'unknown');
      try { await ProviderWebhookEventModel.create({ provider: 'razorpay', eventId, eventType: type, payloadHash: digest(rawBody), signatureHash: digest(signature), evidence: { paymentId: payment.id, orderId: payment.order_id, status: payment.status } }); }
      catch (error) { if (duplicateKey(error)) return { duplicate: true }; throw error; }
      if (String(payment.status) !== 'captured') return { ignored: true };
      const attempt = await PaymentAttemptModel.findOne({ provider: 'razorpay', providerOrderId: String(payment.order_id) });
      if (!attempt) return { ignored: true };
      const result = await applySuccessfulPayment({ attemptId: attempt.id, providerPaymentId: String(payment.id), amountPaise: Number(payment.amount), currency: String(payment.currency), source: 'razorpay_webhook', evidenceHash: digest(rawBody), occurredAt: new Date(Number(payment.created_at) * 1000), audit: { requestId: `razorpay:${eventId}`, shopId: String(attempt.shopId) } });
      return { result };
    },
  };
}

export const paymentService = createPaymentService();

export async function processPaymentReconciliationBatch(service = paymentService, limit = 50): Promise<number> {
  const attempts = await PaymentAttemptModel.find({ provider: { $in: ['cashfree', 'razorpay'] }, status: { $in: ['pending', 'failed'] }, providerOrderId: { $exists: true } }).sort({ updatedAt: 1 }).limit(limit).lean();
  let processed = 0;
  for (const attempt of attempts) {
    try {
      const result = attempt.provider === 'cashfree'
        ? await service.reconcileCashfree(String(attempt._id))
        : await service.reconcileRazorpay(String(attempt._id));
      if (result.reconciled) processed += 1;
    }
    catch (error) {
      await createException({ shopId: String(attempt.shopId), orderId: String(attempt.orderId), attemptId: String(attempt._id), type: 'provider_error', details: { message: error instanceof Error ? error.message : 'Unknown reconciliation failure' } });
    }
  }
  return processed;
}

export async function processPaymentWebhookRetryBatch(service = paymentService, limit = 50): Promise<number> {
  const events = await ProviderWebhookEventModel.find({ provider: 'cashfree', status: { $in: ['received', 'failed'] }, nextAttemptAt: { $lte: new Date() }, paymentAttemptId: { $exists: true } }).sort({ nextAttemptAt: 1, _id: 1 }).limit(limit);
  let processed = 0;
  for (const event of events) {
    try {
      const result = await service.reconcileCashfree(String(event.paymentAttemptId));
      if (result.reconciled) { event.status = 'processed'; event.lastError = null; processed += 1; }
      else {
        event.attempts += 1;
        event.status = event.attempts >= 8 ? 'dead_letter' : 'failed';
        event.lastError = 'No authoritative successful payment found';
        event.nextAttemptAt = new Date(Date.now() + Math.min(24 * 60, 2 ** event.attempts) * 60_000);
      }
    } catch (error) {
      event.attempts += 1;
      event.status = event.attempts >= 8 ? 'dead_letter' : 'failed';
      event.lastError = error instanceof Error ? error.message : 'Unknown webhook retry failure';
      event.nextAttemptAt = new Date(Date.now() + Math.min(24 * 60, 2 ** event.attempts) * 60_000);
    }
    await event.save();
  }
  return processed;
}
