import mongoose, {
  Schema,
  model,
  type InferSchemaType,
  type Model,
} from "mongoose";

const { models } = mongoose;

const limitsSchema = new Schema(
  {
    publishedProducts: { type: Number, required: true, min: 0 },
    imagesPerProduct: { type: Number, required: true, min: 0 },
    variantsPerProduct: { type: Number, required: true, min: 0 },
  },
  { _id: false, strict: "throw" },
);
const featuresSchema = new Schema(
  {
    productVideo: { type: Boolean, default: false },
    advancedReporting: { type: Boolean, default: false },
    premiumThemes: { type: Boolean, default: false },
    csvImportExport: { type: Boolean, default: false },
  },
  { _id: false, strict: "throw" },
);
const planVersionSchema = new Schema(
  {
    code: { type: String, required: true, lowercase: true, trim: true },
    version: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, maxlength: 120 },
    description: { type: String, maxlength: 2000 },
    status: {
      type: String,
      enum: ["draft", "published", "retired"],
      required: true,
      default: "draft",
    },
    billingInterval: {
      type: String,
      enum: ["none", "monthly", "annual"],
      required: true,
    },
    pricePaise: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    limits: { type: limitsSchema, required: true },
    features: { type: featuresSchema, required: true, default: () => ({}) },
    publishedAt: Date,
    retiredAt: Date,
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true },
);
planVersionSchema.index(
  { code: 1, version: 1 },
  { unique: true, name: "unique_plan_version" },
);
planVersionSchema.index(
  { status: 1, code: 1, version: -1 },
  { name: "plan_version_directory" },
);

const subscriptionSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    state: {
      type: String,
      enum: ["scheduled", "active", "cancel_scheduled", "expired", "cancelled"],
      required: true,
    },
    planVersionId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "PlanVersion",
    },
    planSnapshot: {
      code: { type: String, required: true },
      version: { type: Number, required: true },
      name: { type: String, required: true },
      billingInterval: { type: String, required: true },
      pricePaise: { type: Number, required: true },
      currency: { type: String, required: true },
      limits: { type: limitsSchema, required: true },
      features: { type: featuresSchema, required: true },
    },
    startsAt: { type: Date, required: true },
    renewsAt: Date,
    endsAt: Date,
    cancelAt: Date,
    graceEndsAt: Date,
    pendingPlanVersionId: { type: Schema.Types.ObjectId, ref: "PlanVersion" },
    revision: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true },
);
subscriptionSchema.index(
  { shopId: 1, state: 1, createdAt: -1 },
  { name: "subscriptions_by_shop" },
);
subscriptionSchema.index(
  { state: 1, renewsAt: 1, _id: 1 },
  { name: "subscription_renewal_worker" },
);
subscriptionSchema.index(
  { state: 1, "planSnapshot.code": 1, _id: -1 },
  { name: "platform_subscription_directory" },
);
subscriptionSchema.index(
  { shopId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      state: { $in: ["scheduled", "active", "cancel_scheduled"] },
    },
    name: "one_current_subscription_per_shop",
  },
);

const dailyFeePolicySchema = new Schema(
  {
    version: { type: Number, required: true, unique: true, min: 1 },
    enabled: { type: Boolean, required: true, default: false },
    amountPaise: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    eligibleSubscriptionStates: {
      type: [String],
      enum: ["active", "cancel_scheduled"],
      default: [],
    },
    effectiveFrom: { type: String, required: true },
    retiredAt: Date,
  },
  { timestamps: true, strict: "throw" },
);
const commissionPolicySchema = new Schema(
  {
    version: { type: Number, required: true, unique: true, min: 1 },
    enabled: { type: Boolean, required: true, default: false },
    rateBps: { type: Number, required: true, default: 0, min: 0, max: 10000 },
    basis: { type: String, enum: ["verified_collection"] },
    paymentMethods: {
      type: [String],
      enum: ["cashfree_upi", "direct_upi", "razorpay"],
      default: [],
    },
    refundTreatment: { type: String, enum: ["proportional_reversal"] },
    effectiveFrom: { type: Date, required: true },
    retiredAt: Date,
  },
  { timestamps: true, strict: "throw" },
);

const ledgerSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    entryType: {
      type: String,
      enum: [
        "subscription_charge",
        "daily_fee",
        "commission",
        "credit",
        "reversal",
        "adjustment",
        "payment_received",
      ],
      required: true,
    },
    direction: { type: String, enum: ["debit", "credit"], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    referenceKey: { type: String, required: true, maxlength: 200 },
    sourceType: { type: String, required: true, maxlength: 80 },
    sourceId: { type: String, maxlength: 120 },
    reversesEntryId: { type: Schema.Types.ObjectId, ref: "BillingLedgerEntry" },
    policySnapshot: Schema.Types.Mixed,
    description: { type: String, required: true, maxlength: 500 },
    occurredAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, strict: "throw" },
);
ledgerSchema.index(
  { shopId: 1, referenceKey: 1 },
  { unique: true, name: "unique_billing_ledger_reference" },
);
ledgerSchema.index(
  { shopId: 1, occurredAt: -1, _id: -1 },
  { name: "billing_ledger_history" },
);
ledgerSchema.index(
  { entryType: 1, direction: 1, occurredAt: -1, _id: -1 },
  { name: "platform_billing_ledger_directory" },
);

const dailyFeeSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    billingDate: { type: String, required: true },
    feeType: { type: String, enum: ["platform_daily"], required: true },
    policyVersion: { type: Number, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    ledgerEntryId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "BillingLedgerEntry",
    },
  },
  { timestamps: true, strict: "throw" },
);
dailyFeeSchema.index(
  { shopId: 1, feeType: 1, billingDate: 1 },
  { unique: true, name: "unique_daily_fee_assessment" },
);
const commissionSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    orderId: { type: Schema.Types.ObjectId, required: true, ref: "Order" },
    paymentTransactionId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "PaymentTransaction",
    },
    policyVersion: { type: Number, required: true },
    basisAmountPaise: { type: Number, required: true },
    rateBps: { type: Number, required: true },
    assessedPaise: { type: Number, required: true },
    reversedPaise: { type: Number, required: true, default: 0 },
    ledgerEntryId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "BillingLedgerEntry",
    },
  },
  { timestamps: true, strict: "throw" },
);
commissionSchema.index(
  { shopId: 1, orderId: 1, policyVersion: 1 },
  { unique: true, name: "unique_commission_assessment" },
);

const invoiceSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    invoiceNumber: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["draft", "issued", "paid", "void"],
      required: true,
      default: "draft",
    },
    documentKind: {
      type: String,
      enum: ["billing_statement", "tax_invoice"],
      required: true,
      default: "billing_statement",
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    lineItems: [
      {
        ledgerEntryId: { type: Schema.Types.ObjectId, required: true },
        description: { type: String, required: true },
        amountPaise: { type: Number, required: true },
      },
    ],
    subtotalPaise: { type: Number, required: true },
    taxPaise: { type: Number, required: true, default: 0 },
    totalPaise: { type: Number, required: true },
    paidPaise: { type: Number, required: true, default: 0 },
    outstandingPaise: { type: Number, required: true },
    billingSnapshot: Schema.Types.Mixed,
    taxConfigurationFinalized: {
      type: Boolean,
      required: true,
      default: false,
    },
    issuedAt: Date,
    paidAt: Date,
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true },
);
invoiceSchema.index(
  { shopId: 1, periodStart: -1, _id: -1 },
  { name: "invoice_history" },
);
invoiceSchema.index(
  { shopId: 1, periodStart: 1, periodEnd: 1 },
  { unique: true, name: "unique_shop_billing_period" },
);
invoiceSchema.index(
  { status: 1, documentKind: 1, periodStart: -1, _id: -1 },
  { name: "platform_invoice_directory" },
);
const billingPaymentSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, required: true, ref: "Shop" },
    invoiceId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "BillingInvoice",
    },
    method: {
      type: String,
      enum: ["manual_bank", "manual_upi"],
      required: true,
    },
    reference: { type: String, required: true, maxlength: 120 },
    amountPaise: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ["verified"], required: true },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "PlatformAdmin",
    },
    verifiedAt: { type: Date, required: true },
    evidenceNote: { type: String, required: true, maxlength: 1000 },
    ledgerEntryId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "BillingLedgerEntry",
    },
  },
  { timestamps: true, strict: "throw" },
);
billingPaymentSchema.index(
  { method: 1, reference: 1 },
  { unique: true, name: "unique_platform_payment_reference" },
);
billingPaymentSchema.index(
  { shopId: 1, createdAt: -1 },
  { name: "platform_payments_by_shop" },
);

export type PlanVersion = InferSchemaType<typeof planVersionSchema>;
export const PlanVersionModel =
  (models.PlanVersion as Model<PlanVersion> | undefined) ??
  model<PlanVersion>("PlanVersion", planVersionSchema);
export type ShopSubscription = InferSchemaType<typeof subscriptionSchema>;
export const ShopSubscriptionModel =
  (models.ShopSubscription as Model<ShopSubscription> | undefined) ??
  model<ShopSubscription>("ShopSubscription", subscriptionSchema);
export type DailyFeePolicy = InferSchemaType<typeof dailyFeePolicySchema>;
export const DailyFeePolicyModel =
  (models.DailyFeePolicy as Model<DailyFeePolicy> | undefined) ??
  model<DailyFeePolicy>("DailyFeePolicy", dailyFeePolicySchema);
export type CommissionPolicy = InferSchemaType<typeof commissionPolicySchema>;
export const CommissionPolicyModel =
  (models.CommissionPolicy as Model<CommissionPolicy> | undefined) ??
  model<CommissionPolicy>("CommissionPolicy", commissionPolicySchema);
export type BillingLedgerEntry = InferSchemaType<typeof ledgerSchema>;
export const BillingLedgerEntryModel =
  (models.BillingLedgerEntry as Model<BillingLedgerEntry> | undefined) ??
  model<BillingLedgerEntry>("BillingLedgerEntry", ledgerSchema);
export type DailyFeeAssessment = InferSchemaType<typeof dailyFeeSchema>;
export const DailyFeeAssessmentModel =
  (models.DailyFeeAssessment as Model<DailyFeeAssessment> | undefined) ??
  model<DailyFeeAssessment>("DailyFeeAssessment", dailyFeeSchema);
export type CommissionAssessment = InferSchemaType<typeof commissionSchema>;
export const CommissionAssessmentModel =
  (models.CommissionAssessment as Model<CommissionAssessment> | undefined) ??
  model<CommissionAssessment>("CommissionAssessment", commissionSchema);
export type BillingInvoice = InferSchemaType<typeof invoiceSchema>;
export const BillingInvoiceModel =
  (models.BillingInvoice as Model<BillingInvoice> | undefined) ??
  model<BillingInvoice>("BillingInvoice", invoiceSchema);
export type PlatformBillingPayment = InferSchemaType<
  typeof billingPaymentSchema
>;
export const PlatformBillingPaymentModel =
  (models.PlatformBillingPayment as
    | Model<PlatformBillingPayment>
    | undefined) ??
  model<PlatformBillingPayment>("PlatformBillingPayment", billingPaymentSchema);
