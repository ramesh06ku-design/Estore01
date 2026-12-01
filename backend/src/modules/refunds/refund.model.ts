import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const refundRequestStatuses = ['pending', 'processing', 'succeeded', 'failed', 'manual_review'] as const;

const requestSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  returnRequestId: { type: Schema.Types.ObjectId, required: true, ref: 'ReturnRequest' }, customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  paymentAttemptId: { type: Schema.Types.ObjectId, required: true, ref: 'PaymentAttempt' },
  provider: { type: String, enum: ['cashfree', 'razorpay', 'direct_upi'], required: true },
  status: { type: String, enum: refundRequestStatuses, required: true, default: 'pending' },
  amountPaise: { type: Number, required: true, min: 1 }, currency: { type: String, enum: ['INR'], required: true, default: 'INR' },
  idempotencyKey: { type: String, required: true, maxlength: 128 }, providerRefundId: { type: String, maxlength: 160 },
  providerStatus: { type: String, maxlength: 80 }, failureCode: { type: String, maxlength: 100 }, failureMessage: { type: String, maxlength: 500 },
  manualReference: { type: String, maxlength: 100 }, manualEvidenceReference: { type: String, maxlength: 500 },
  verifierId: { type: Schema.Types.ObjectId }, verifiedAt: { type: Date }, completedAt: { type: Date },
  nextReconciliationAt: { type: Date }, attempts: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
requestSchema.index({ shopId: 1, orderId: 1, idempotencyKey: 1 }, { unique: true, name: 'unique_refund_idempotency' });
requestSchema.index({ provider: 1, providerRefundId: 1 }, { unique: true, partialFilterExpression: { providerRefundId: { $type: 'string' } }, name: 'unique_provider_refund' });
requestSchema.index({ shopId: 1, returnRequestId: 1, createdAt: -1 }, { name: 'refunds_by_return' });
requestSchema.index({ status: 1, nextReconciliationAt: 1, _id: 1 }, { name: 'refund_reconciliation_queue' });

const transactionSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  refundRequestId: { type: Schema.Types.ObjectId, required: true, ref: 'RefundRequest' }, provider: { type: String, required: true },
  providerTransactionId: { type: String, required: true, maxlength: 160 },
  type: { type: String, enum: ['requested', 'provider_pending', 'provider_failed', 'provider_succeeded', 'manual_succeeded'], required: true },
  amountPaise: { type: Number, required: true, min: 1 }, currency: { type: String, enum: ['INR'], required: true },
  evidenceHash: { type: String, required: true }, occurredAt: { type: Date, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
transactionSchema.index({ provider: 1, providerTransactionId: 1, type: 1 }, { unique: true, name: 'unique_refund_transaction' });
transactionSchema.index({ shopId: 1, orderId: 1, createdAt: -1 }, { name: 'refund_financial_history' });
transactionSchema.index({ shopId: 1, type: 1, occurredAt: 1, refundRequestId: 1 }, { name: 'dashboard_successful_refunds' });
transactionSchema.index({ shopId: 1, occurredAt: -1, _id: -1 }, { name: 'refund_transaction_reports' });
transactionSchema.index({ type: 1, occurredAt: 1, refundRequestId: 1 }, { name: 'platform_successful_refunds' });

const verificationSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  refundRequestId: { type: Schema.Types.ObjectId, required: true, ref: 'RefundRequest' },
  source: { type: String, enum: ['cashfree_api', 'cashfree_reconciliation', 'razorpay_api', 'razorpay_reconciliation', 'direct_upi_admin'], required: true },
  outcome: { type: String, enum: ['pending', 'accepted', 'rejected', 'quarantined'], required: true },
  reason: { type: String, required: true, maxlength: 500 }, actorId: { type: Schema.Types.ObjectId }, evidenceHash: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
verificationSchema.index({ shopId: 1, refundRequestId: 1, createdAt: 1 }, { name: 'refund_verification_history' });

const exceptionSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  refundRequestId: { type: Schema.Types.ObjectId, ref: 'RefundRequest' },
  type: { type: String, enum: ['provider_error', 'amount_mismatch', 'reference_mismatch', 'status_unknown'], required: true },
  status: { type: String, enum: ['open', 'retrying', 'resolved', 'dead_letter'], required: true, default: 'open' },
  details: { type: Schema.Types.Mixed, required: true }, attempts: { type: Number, required: true, default: 0 }, nextRetryAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date }, resolutionNote: { type: String, maxlength: 1000 },
}, { timestamps: true, strict: 'throw' });
exceptionSchema.index({ status: 1, nextRetryAt: 1, _id: 1 }, { name: 'refund_exception_retry_queue' });
exceptionSchema.index({ shopId: 1, status: 1, createdAt: -1 }, { name: 'refund_exceptions_by_shop' });

export type RefundRequest = InferSchemaType<typeof requestSchema>;
export const RefundRequestModel = (models.RefundRequest as Model<RefundRequest> | undefined) ?? model<RefundRequest>('RefundRequest', requestSchema);
export type RefundTransaction = InferSchemaType<typeof transactionSchema>;
export const RefundTransactionModel = (models.RefundTransaction as Model<RefundTransaction> | undefined) ?? model<RefundTransaction>('RefundTransaction', transactionSchema);
export type RefundVerificationEvent = InferSchemaType<typeof verificationSchema>;
export const RefundVerificationEventModel = (models.RefundVerificationEvent as Model<RefundVerificationEvent> | undefined) ?? model<RefundVerificationEvent>('RefundVerificationEvent', verificationSchema);
export type RefundReconciliationException = InferSchemaType<typeof exceptionSchema>;
export const RefundReconciliationExceptionModel = (models.RefundReconciliationException as Model<RefundReconciliationException> | undefined) ?? model<RefundReconciliationException>('RefundReconciliationException', exceptionSchema);
