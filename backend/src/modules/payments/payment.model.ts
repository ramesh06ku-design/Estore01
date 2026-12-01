import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const paymentMethods = ['cashfree_upi', 'direct_upi', 'razorpay'] as const;
export const paymentAttemptStatuses = ['initiating', 'pending', 'requires_review', 'succeeded', 'failed', 'rejected', 'manual_resolution'] as const;

const settingsSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, unique: true, ref: 'Shop' },
  directUpiEnabled: { type: Boolean, default: false },
  directUpiId: { type: String, trim: true, lowercase: true, maxlength: 320 },
  directUpiPayeeName: { type: String, trim: true, maxlength: 120 },
  cashfreeUpiEnabled: { type: Boolean, default: false },
  razorpayEnabled: { type: Boolean, default: false },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

const attemptSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  method: { type: String, enum: paymentMethods, required: true },
  provider: { type: String, enum: ['cashfree', 'direct_upi', 'razorpay'], required: true },
  status: { type: String, enum: paymentAttemptStatuses, default: 'initiating', required: true },
  amountPaise: { type: Number, required: true, min: 0 },
  currency: { type: String, enum: ['INR'], default: 'INR', required: true },
  idempotencyKey: { type: String, required: true, maxlength: 128 },
  providerOrderId: { type: String, maxlength: 120 },
  providerPaymentId: { type: String, maxlength: 120 },
  paymentSessionId: { type: String, maxlength: 1000, select: false },
  upiSnapshot: {
    upiId: { type: String, maxlength: 320 }, payeeName: { type: String, maxlength: 120 },
    upiUri: { type: String, maxlength: 2000 },
  },
  manualUtr: { type: String, uppercase: true, trim: true, maxlength: 50 },
  proofProviderPublicId: { type: String, maxlength: 500 },
  proofDeliveryUrl: { type: String, maxlength: 2000, select: false },
  proofMimeType: { type: String, maxlength: 100 },
  proofBytes: { type: Number, min: 0 },
  proofUploadTokenHash: { type: String, select: false },
  proofSubmittedAt: { type: Date },
  verifiedAmountPaise: { type: Number, min: 0 },
  verifiedRecipient: { type: String, maxlength: 320 },
  verifierId: { type: Schema.Types.ObjectId },
  verifiedAt: { type: Date },
  verificationNotes: { type: String, maxlength: 1000 },
  failureCode: { type: String, maxlength: 100 },
  failureMessage: { type: String, maxlength: 500 },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
attemptSchema.index({ shopId: 1, customerId: 1, orderId: 1, idempotencyKey: 1 }, { unique: true, name: 'unique_payment_attempt_idempotency' });
attemptSchema.index({ provider: 1, providerOrderId: 1 }, { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string' } }, name: 'unique_provider_order_reference' });
attemptSchema.index({ provider: 1, providerPaymentId: 1 }, { unique: true, partialFilterExpression: { providerPaymentId: { $type: 'string' } }, name: 'unique_provider_payment_reference' });
attemptSchema.index({ shopId: 1, method: 1, status: 1, createdAt: -1 }, { name: 'payment_attempt_admin_queue' });
attemptSchema.index({ shopId: 1, manualUtr: 1 }, { sparse: true, name: 'direct_upi_reference_investigation' });
attemptSchema.index({ shopId: 1, manualUtr: 1, status: 1 }, { unique: true, partialFilterExpression: { manualUtr: { $type: 'string' }, status: 'succeeded' }, name: 'unique_successful_direct_upi_reference' });

const transactionSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  attemptId: { type: Schema.Types.ObjectId, required: true, ref: 'PaymentAttempt' },
  provider: { type: String, required: true },
  providerTransactionId: { type: String, required: true, maxlength: 120 },
  type: { type: String, enum: ['payment_success', 'payment_failure', 'manual_approval', 'manual_rejection'], required: true },
  amountPaise: { type: Number, required: true, min: 0 },
  currency: { type: String, enum: ['INR'], required: true },
  evidenceHash: { type: String, required: true },
  occurredAt: { type: Date, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
transactionSchema.index({ provider: 1, providerTransactionId: 1, type: 1 }, { unique: true, name: 'unique_financial_transaction' });
transactionSchema.index({ shopId: 1, createdAt: -1, _id: -1 }, { name: 'payment_transactions_by_shop' });
transactionSchema.index({ shopId: 1, type: 1, occurredAt: 1, orderId: 1 }, { name: 'dashboard_verified_payments' });
transactionSchema.index({ shopId: 1, occurredAt: -1, _id: -1 }, { name: 'payment_transaction_reports' });
transactionSchema.index({ type: 1, occurredAt: 1, orderId: 1 }, { name: 'platform_verified_payments' });

const verificationSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  attemptId: { type: Schema.Types.ObjectId, ref: 'PaymentAttempt' },
  source: { type: String, enum: ['cashfree_webhook', 'cashfree_reconciliation', 'direct_upi_admin', 'razorpay_webhook', 'razorpay_reconciliation'], required: true },
  outcome: { type: String, enum: ['accepted', 'rejected', 'quarantined', 'ignored'], required: true },
  reason: { type: String, required: true, maxlength: 500 },
  actorId: { type: Schema.Types.ObjectId },
  evidenceHash: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
verificationSchema.index({ shopId: 1, attemptId: 1, createdAt: -1 }, { name: 'payment_verification_history' });

const webhookSchema = new Schema({
  provider: { type: String, enum: ['cashfree', 'razorpay'], required: true },
  eventId: { type: String, required: true, maxlength: 160 },
  eventType: { type: String, required: true, maxlength: 120 },
  payloadHash: { type: String, required: true },
  signatureHash: { type: String, required: true },
  occurredAt: { type: Date },
  status: { type: String, enum: ['received', 'processed', 'ignored', 'failed', 'dead_letter'], default: 'received' },
  attempts: { type: Number, default: 0, min: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
  lastError: { type: String, maxlength: 1000 },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  paymentAttemptId: { type: Schema.Types.ObjectId, ref: 'PaymentAttempt' },
  evidence: { type: Schema.Types.Mixed },
}, { timestamps: true, strict: 'throw' });
webhookSchema.index({ provider: 1, eventId: 1, eventType: 1 }, { unique: true, name: 'unique_provider_webhook_event' });
webhookSchema.index({ status: 1, nextAttemptAt: 1, _id: 1 }, { name: 'webhook_retry_queue' });

const exceptionSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  attemptId: { type: Schema.Types.ObjectId, ref: 'PaymentAttempt' },
  type: { type: String, enum: ['amount_mismatch', 'currency_mismatch', 'provider_reference_mismatch', 'paid_but_unfulfillable', 'duplicate_manual_reference', 'provider_error'], required: true },
  status: { type: String, enum: ['open', 'retrying', 'resolved', 'dead_letter'], default: 'open' },
  details: { type: Schema.Types.Mixed, required: true },
  attempts: { type: Number, default: 0, min: 0 },
  nextRetryAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date },
  resolutionNote: { type: String, maxlength: 1000 },
}, { timestamps: true, strict: 'throw' });
exceptionSchema.index({ status: 1, nextRetryAt: 1, _id: 1 }, { name: 'payment_reconciliation_retry_queue' });
exceptionSchema.index({ shopId: 1, status: 1, createdAt: -1 }, { name: 'payment_exceptions_by_shop' });

export type ShopPaymentSettings = InferSchemaType<typeof settingsSchema>;
export const ShopPaymentSettingsModel = (models.ShopPaymentSettings as Model<ShopPaymentSettings> | undefined) ?? model<ShopPaymentSettings>('ShopPaymentSettings', settingsSchema);
export type PaymentAttempt = InferSchemaType<typeof attemptSchema>;
export const PaymentAttemptModel = (models.PaymentAttempt as Model<PaymentAttempt> | undefined) ?? model<PaymentAttempt>('PaymentAttempt', attemptSchema);
export type PaymentTransaction = InferSchemaType<typeof transactionSchema>;
export const PaymentTransactionModel = (models.PaymentTransaction as Model<PaymentTransaction> | undefined) ?? model<PaymentTransaction>('PaymentTransaction', transactionSchema);
export type PaymentVerificationEvent = InferSchemaType<typeof verificationSchema>;
export const PaymentVerificationEventModel = (models.PaymentVerificationEvent as Model<PaymentVerificationEvent> | undefined) ?? model<PaymentVerificationEvent>('PaymentVerificationEvent', verificationSchema);
export type ProviderWebhookEvent = InferSchemaType<typeof webhookSchema>;
export const ProviderWebhookEventModel = (models.ProviderWebhookEvent as Model<ProviderWebhookEvent> | undefined) ?? model<ProviderWebhookEvent>('ProviderWebhookEvent', webhookSchema);
export type ReconciliationException = InferSchemaType<typeof exceptionSchema>;
export const ReconciliationExceptionModel = (models.ReconciliationException as Model<ReconciliationException> | undefined) ?? model<ReconciliationException>('ReconciliationException', exceptionSchema);
