import { z } from "zod";
const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const limits = z
  .object({
    publishedProducts: z.number().int().min(0),
    imagesPerProduct: z.number().int().min(0),
    variantsPerProduct: z.number().int().min(0),
  })
  .strict();
const features = z
  .object({
    productVideo: z.boolean().default(false),
    advancedReporting: z.boolean().default(false),
    premiumThemes: z.boolean().default(false),
    csvImportExport: z.boolean().default(false),
  })
  .strict();
export const planCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_-]{2,40}$/),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    billingInterval: z.enum(["none", "monthly", "annual"]),
    pricePaise: money,
    limits,
    features,
  })
  .strict();
export const planPatchSchema = planCreateSchema
  .omit({ code: true })
  .partial()
  .refine((x) => Object.keys(x).length > 0);
export const idSchema = objectId;
export const pageSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: objectId.optional(),
  })
  .strict();
export const planPageSchema = pageSchema.extend({
  search: z.string().trim().min(2).max(100).optional(),
  status: z.enum(["draft", "published", "retired"]).optional(),
  code: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/).optional(),
}).strict();
export const subscriptionPageSchema = pageSchema.extend({
  search: z.string().trim().min(2).max(100).optional(),
  state: z.enum(["scheduled", "active", "cancel_scheduled", "expired", "cancelled"]).optional(),
  planCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/).optional(),
  from: date.optional(),
  to: date.optional(),
}).strict().refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "from must not be after to",
  path: ["to"],
});
export const subscriptionAssignSchema = z
  .object({
    shopId: objectId,
    planVersionId: objectId,
    startsAt: z.coerce.date(),
    renewsAt: z.coerce.date().optional(),
  })
  .strict();
export const subscriptionActionSchema = z
  .object({
    action: z.enum([
      "schedule_plan_change",
      "schedule_cancellation",
      "cancel",
      "expire",
      "correct",
    ]),
    planVersionId: objectId.optional(),
    effectiveAt: z.coerce.date().optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export const dailyPolicySchema = z
  .object({
    enabled: z.boolean(),
    amountPaise: money.optional(),
    eligibleSubscriptionStates: z
      .array(z.enum(["active", "cancel_scheduled"]))
      .max(2)
      .default([]),
    effectiveFrom: date,
  })
  .strict()
  .superRefine((v, c) => {
    if (v.enabled && (!v.amountPaise || !v.eligibleSubscriptionStates.length))
      c.addIssue({
        code: "custom",
        message:
          "Enabled daily fee requires a positive amount and eligible states",
      });
  });
export const commissionPolicySchema = z
  .object({
    enabled: z.boolean(),
    rateBps: z.number().int().min(0).max(10000).optional(),
    basis: z.literal("verified_collection").optional(),
    paymentMethods: z
      .array(z.enum(["cashfree_upi", "direct_upi", "razorpay"]))
      .max(3)
      .default([]),
    refundTreatment: z.literal("proportional_reversal").optional(),
    effectiveFrom: z.coerce.date(),
  })
  .strict()
  .superRefine((v, c) => {
    if (
      v.enabled &&
      (v.rateBps === undefined ||
        !v.basis ||
        !v.refundTreatment ||
        !v.paymentMethods.length)
    )
      c.addIssue({
        code: "custom",
        message:
          "Enabled commission requires rate, basis, methods and refund treatment",
      });
  });
export const adjustmentSchema = z
  .object({
    shopId: objectId,
    direction: z.enum(["debit", "credit"]),
    amountPaise: z.number().int().positive(),
    referenceKey: z.string().trim().min(8).max(200),
    description: z.string().trim().min(3).max(500),
  })
  .strict();
export const invoiceGenerateSchema = z
  .object({
    shopId: objectId,
    periodStart: z.coerce.date(),
    periodEnd: z.coerce.date(),
  })
  .strict()
  .refine((v) => v.periodStart < v.periodEnd, {
    message: "periodStart must precede periodEnd",
  });
export const paymentConfirmSchema = z
  .object({
    invoiceId: objectId,
    method: z.enum(["manual_bank", "manual_upi"]),
    reference: z.string().trim().min(4).max(120),
    amountPaise: z.number().int().positive(),
    evidenceNote: z.string().trim().min(3).max(1000),
  })
  .strict();
const entryType = z.enum(["subscription_charge", "daily_fee", "commission", "credit", "reversal", "adjustment", "payment_received"]);
const invoiceStatus = z.enum(["draft", "issued", "paid", "void"]);
export const billingAccountPageSchema = pageSchema.extend({ search: z.string().trim().min(2).max(100).optional(), planCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/).optional(), balance: z.enum(["outstanding", "credit", "settled"]).optional() }).strict();
export const ledgerPageSchema = pageSchema.extend({ shopId: objectId.optional(), entryType: entryType.optional(), direction: z.enum(["debit", "credit"]).optional(), reference: z.string().trim().min(2).max(200).optional(), from: date.optional(), to: date.optional() }).strict().refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "from must not be after to" });
export const invoicePageSchema = pageSchema.extend({ shopId: objectId.optional(), search: z.string().trim().min(2).max(100).optional(), status: invoiceStatus.optional(), documentKind: z.enum(["billing_statement", "tax_invoice"]).optional(), from: date.optional(), to: date.optional() }).strict().refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "from must not be after to" });
export const assessmentPageSchema = pageSchema.extend({ shopId: objectId.optional(), from: date.optional(), to: date.optional() }).strict().refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "from must not be after to" });
export const paymentPageSchema = pageSchema.extend({ shopId: objectId.optional(), method: z.enum(["manual_bank", "manual_upi"]).optional(), reference: z.string().trim().min(2).max(120).optional() }).strict();
