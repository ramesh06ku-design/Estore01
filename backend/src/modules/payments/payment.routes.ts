import { Router, type Request } from 'express';
import { z } from 'zod';
import { AppError } from '../../common/errors/app-error.js';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { env } from '../../config/env.js';
import { authenticate, requireRole, requireTenantRole } from '../auth/auth.middleware.js';
import { PaymentVerificationEventModel } from './payment.model.js';
import { requireStorefrontOperational } from '../shops/storefront-access.middleware.js';
import { requireGlobalPaymentInitiation } from '../platform-operations/platform-operations.middleware.js';
import { paymentService } from './payment.service.js';
import {
  approveManualSchema, initiatePaymentSchema, paymentIdSchema, paymentListSchema,
  paymentSettingsSchema, proofSubmissionSchema, rejectManualSchema, resolveExceptionSchema,
} from './payment.validation.js';

const idempotencyKeySchema = z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/);
const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant?.shopId });

export const customerPaymentRouter = Router();
customerPaymentRouter.use(authenticate, requireTenantRole('customer'));
customerPaymentRouter.get('/payments/methods', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.methods(req.tenant!.shopId) });
}));
customerPaymentRouter.post('/orders/:orderId/payments', requireGlobalPaymentInitiation, requireStorefrontOperational, asyncHandler(async (req, res) => {
  const rawKey = req.get('idempotency-key');
  if (!rawKey) throw new AppError(400, 'Idempotency-Key header is required', 'IDEMPOTENCY_KEY_REQUIRED');
  const { method } = initiatePaymentSchema.parse(req.body);
  const data = await paymentService.initiate(
    req.tenant!.shopId, req.auth!.subject, paymentIdSchema.parse(req.params.orderId), method,
    idempotencyKeySchema.parse(rawKey), req.auth!, audit(req),
  );
  res.status(201).json({ success: true, data });
}));
customerPaymentRouter.get('/payments/:attemptId', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.status(req.tenant!.shopId, req.auth!.subject, paymentIdSchema.parse(req.params.attemptId)) });
}));
customerPaymentRouter.post('/payments/:attemptId/proof/authorize', asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await paymentService.authorizeProof(req.tenant!.shopId, req.auth!.subject, paymentIdSchema.parse(req.params.attemptId)) });
}));
customerPaymentRouter.post('/payments/:attemptId/proof', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.submitProof(req.tenant!.shopId, req.auth!.subject, paymentIdSchema.parse(req.params.attemptId), proofSubmissionSchema.parse(req.body), req.auth!, audit(req)) });
}));

export const adminPaymentRouter = Router();
adminPaymentRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminPaymentRouter.get('/settings', asyncHandler(async (req, res) => res.json({ success: true, data: await paymentService.settings(req.tenant!.shopId) })));
adminPaymentRouter.put('/settings', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.updateSettings(req.tenant!.shopId, paymentSettingsSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminPaymentRouter.get('/direct-upi/queue', asyncHandler(async (req, res) => {
  const { limit } = paymentListSchema.parse(req.query);
  res.json({ success: true, data: await paymentService.queue(req.tenant!.shopId, limit) });
}));
adminPaymentRouter.get('/attempts/:attemptId/evidence', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.evidence(req.tenant!.shopId, paymentIdSchema.parse(req.params.attemptId)) });
}));
adminPaymentRouter.post('/attempts/:attemptId/approve', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await paymentService.approve(req.tenant!.shopId, paymentIdSchema.parse(req.params.attemptId), approveManualSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminPaymentRouter.post('/attempts/:attemptId/reject', asyncHandler(async (req, res) => {
  const { notes } = rejectManualSchema.parse(req.body);
  res.json({ success: true, data: await paymentService.reject(req.tenant!.shopId, paymentIdSchema.parse(req.params.attemptId), notes, req.auth!, audit(req)) });
}));
adminPaymentRouter.get('/transactions', asyncHandler(async (req, res) => {
  const { limit } = paymentListSchema.parse(req.query);
  res.json({ success: true, data: await paymentService.transactions(req.tenant!.shopId, limit) });
}));
adminPaymentRouter.get('/exceptions', asyncHandler(async (req, res) => {
  const { limit } = paymentListSchema.parse(req.query);
  res.json({ success: true, data: await paymentService.exceptions(req.tenant!.shopId, limit) });
}));
adminPaymentRouter.post('/exceptions/:exceptionId/resolve', asyncHandler(async (req, res) => {
  const { note } = resolveExceptionSchema.parse(req.body);
  res.json({ success: true, data: await paymentService.resolveException(req.tenant!.shopId, paymentIdSchema.parse(req.params.exceptionId), note, req.auth!, audit(req)) });
}));

export const platformPaymentRouter = Router();
platformPaymentRouter.use(authenticate, requireRole('super_admin'));
platformPaymentRouter.get('/exceptions', asyncHandler(async (req, res) => res.json({ success: true, data: await paymentService.exceptions(undefined, 100) })));
platformPaymentRouter.post('/exceptions/:exceptionId/resolve', asyncHandler(async (req, res) => {
  const { note } = resolveExceptionSchema.parse(req.body);
  res.json({ success: true, data: await paymentService.resolveException(undefined, paymentIdSchema.parse(req.params.exceptionId), note, req.auth!, { requestId: req.requestId, actor: req.auth }) });
}));
platformPaymentRouter.get('/readiness', (_req, res) => {
  const cashfreeCredentials = Boolean(env.CASHFREE_CLIENT_ID && env.CASHFREE_CLIENT_SECRET);
  const productionApproved = env.CASHFREE_PRODUCTION_COLLECTION_ENABLED === 'true' && env.CASHFREE_SETTLEMENT_APPROVED === 'true' && env.CASHFREE_SETTLEMENT_MODEL !== 'disabled';
  res.json({ success: true, data: {
    cashfree: { enabled: env.CASHFREE_ENABLED === 'true', environment: env.CASHFREE_ENVIRONMENT, credentialsConfigured: cashfreeCredentials, settlementModel: env.CASHFREE_SETTLEMENT_MODEL, productionApproved, ready: env.CASHFREE_ENABLED === 'true' && cashfreeCredentials && (env.CASHFREE_ENVIRONMENT === 'sandbox' || productionApproved) },
    razorpay: { enabled: env.RAZORPAY_ENABLED === 'true', credentialsConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET) },
  } });
});
platformPaymentRouter.get('/audit-summary', asyncHandler(async (_req, res) => {
  const data = await PaymentVerificationEventModel.aggregate([{ $group: { _id: { source: '$source', outcome: '$outcome' }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]);
  res.json({ success: true, data });
}));

export const providerPaymentRouter = Router();
providerPaymentRouter.post('/cashfree/webhook', asyncHandler(async (req, res) => {
  if (!req.rawBody) throw new AppError(400, 'Raw webhook body is required', 'RAW_BODY_REQUIRED');
  const signature = req.get('x-webhook-signature');
  const timestamp = req.get('x-webhook-timestamp');
  if (!signature || !timestamp) throw new AppError(401, 'Webhook signature headers are required', 'INVALID_WEBHOOK_SIGNATURE');
  res.json({ success: true, data: await paymentService.cashfreeWebhook(req.rawBody, timestamp, signature) });
}));
providerPaymentRouter.post('/razorpay/webhook', asyncHandler(async (req, res) => {
  if (!req.rawBody) throw new AppError(400, 'Raw webhook body is required', 'RAW_BODY_REQUIRED');
  const signature = req.get('x-razorpay-signature');
  const eventId = req.get('x-razorpay-event-id');
  if (!signature || !eventId) throw new AppError(401, 'Webhook signature headers are required', 'INVALID_WEBHOOK_SIGNATURE');
  res.json({ success: true, data: await paymentService.razorpayWebhook(req.rawBody, signature, eventId) });
}));
