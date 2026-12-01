import mongoose, { Types, type ClientSession } from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { recordAuditEvent, type AuditContext } from "../audit/audit.service.js";
import type { AuthPrincipal } from "../auth/auth.types.js";
import { PaymentTransactionModel } from "../payments/payment.model.js";
import { PlanModel } from "../plans/plan.model.js";
import { RefundTransactionModel } from "../refunds/refund.model.js";
import { ShopModel } from "../shops/shop.model.js";
import {
  BillingInvoiceModel,
  BillingLedgerEntryModel,
  CommissionAssessmentModel,
  CommissionPolicyModel,
  DailyFeeAssessmentModel,
  DailyFeePolicyModel,
  PlanVersionModel,
  PlatformBillingPaymentModel,
  ShopSubscriptionModel,
} from "./billing.model.js";

const oid = (v: string) => new Types.ObjectId(v);
const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === 11000;
const page = <T extends { _id: unknown }>(items: T[], limit: number) => ({
  items,
  nextCursor: items.length === limit ? String(items.at(-1)!._id) : null,
});
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const istRange = (from?: string, to?: string) => from || to ? ({ ...(from ? { $gte: new Date(`${from}T00:00:00+05:30`) } : {}), ...(to ? { $lt: new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000) } : {}) }) : undefined;
async function shopSummaries(ids: unknown[]) {
  const shops = await ShopModel.find({ _id: { $in: ids } }).select("name slug status planCode").lean();
  return new Map(shops.map((shop) => [String(shop._id), shop]));
}
async function ledger(
  input: {
    shopId: string | Types.ObjectId;
    entryType: string;
    direction: "debit" | "credit";
    amountPaise: number;
    referenceKey: string;
    sourceType: string;
    sourceId?: string;
    description: string;
    policySnapshot?: unknown;
    reversesEntryId?: Types.ObjectId;
  },
  session: ClientSession,
) {
  const created = await BillingLedgerEntryModel.create(
    [{ ...input, currency: "INR", occurredAt: new Date() }],
    { session },
  );
  return created[0]!;
}
async function balance(shopId: string | Types.ObjectId) {
  const x = await BillingLedgerEntryModel.aggregate<{ balance: number }>([
    { $match: { shopId: typeof shopId === "string" ? oid(shopId) : shopId } },
    {
      $group: {
        _id: null,
        balance: {
          $sum: {
            $cond: [
              { $eq: ["$direction", "debit"] },
              "$amountPaise",
              { $multiply: ["$amountPaise", -1] },
            ],
          },
        },
      },
    },
  ]);
  return x[0]?.balance ?? 0;
}
async function publishedPlan(id: string) {
  const p = await PlanVersionModel.findOne({
    _id: id,
    status: "published",
  }).lean();
  if (!p)
    throw new AppError(
      404,
      "Published plan version not found",
      "PLAN_VERSION_NOT_FOUND",
    );
  return p;
}
export const billingService = {
  async createPlan(
    input: Record<string, unknown>,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const last = await PlanVersionModel.findOne({ code: input.code })
      .sort({ version: -1 })
      .select("version")
      .lean();
    const plan = await PlanVersionModel.create({
      ...input,
      version: (last?.version ?? 0) + 1,
      status: "draft",
    });
    await recordAuditEvent({
      ...audit,
      actor,
      action: "billing.plan_version_created",
      targetType: "plan_version",
      targetId: plan.id,
      metadata: { code: String(input.code), version: plan.version },
    });
    return plan;
  },
  async updatePlan(
    id: string,
    input: Record<string, unknown>,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const p = await PlanVersionModel.findOneAndUpdate(
      { _id: id, status: "draft" },
      { $set: input },
      { new: true, runValidators: true },
    );
    if (!p)
      throw new AppError(
        409,
        "Only draft plan versions may be edited",
        "PLAN_VERSION_IMMUTABLE",
      );
    await recordAuditEvent({
      ...audit,
      actor,
      action: "billing.plan_version_updated",
      targetType: "plan_version",
      targetId: id,
    });
    return p;
  },
  async publishPlan(id: string, actor: AuthPrincipal, audit: AuditContext) {
    const s = await mongoose.startSession();
    try {
      let result: unknown;
      await s.withTransaction(async () => {
        const p = await PlanVersionModel.findOneAndUpdate(
          { _id: id, status: "draft" },
          { $set: { status: "published", publishedAt: new Date() } },
          { new: true, session: s },
        );
        if (!p)
          throw new AppError(
            409,
            "Only draft plans may be published",
            "INVALID_PLAN_TRANSITION",
          );
        await PlanModel.findOneAndUpdate(
          { code: p.code },
          {
            $set: {
              name: p.name,
              monthlyPricePaise: p.billingInterval === "monthly" ? p.pricePaise : 0,
              limits: p.limits,
              features: p.features,
              active: true,
            },
          },
          { upsert: true, session: s },
        );
        await recordAuditEvent(
          {
            ...audit,
            actor,
            action: "billing.plan_version_published",
            targetType: "plan_version",
            targetId: id,
            metadata: { code: p.code, version: p.version },
          },
          s,
        );
        result = p;
      });
      return result;
    } finally {
      await s.endSession();
    }
  },
  async retirePlan(id: string, actor: AuthPrincipal, audit: AuditContext) {
    const p = await PlanVersionModel.findOneAndUpdate(
      { _id: id, status: "published" },
      { $set: { status: "retired", retiredAt: new Date() } },
      { new: true },
    );
    if (!p)
      throw new AppError(
        409,
        "Only published plans may be retired",
        "INVALID_PLAN_TRANSITION",
      );
    await recordAuditEvent({
      ...audit,
      actor,
      action: "billing.plan_version_retired",
      targetType: "plan_version",
      targetId: id,
    });
    return p;
  },
  async plans(input: { limit: number; cursor?: string | undefined; search?: string | undefined; status?: string | undefined; code?: string | undefined }) {
    const search = input.search ? new RegExp(escapeRegex(input.search), "i") : undefined;
    const items = await PlanVersionModel.find({
      ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.code ? { code: input.code } : {}),
      ...(search ? { $or: [{ name: search }, { code: search }] } : {}),
    })
      .sort({ _id: -1 })
      .limit(input.limit)
      .lean();
    return page(items, input.limit);
  },
  async plan(id: string) {
    const plan = await PlanVersionModel.findById(id).lean();
    if (!plan) throw new AppError(404, "Plan version not found", "PLAN_VERSION_NOT_FOUND");
    const subscriptionCount = await ShopSubscriptionModel.countDocuments({ planVersionId: plan._id });
    return { plan, subscriptionCount };
  },
  async assignSubscription(
    input: {
      shopId: string;
      planVersionId: string;
      startsAt: Date;
      renewsAt?: Date;
    },
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const [shop, plan] = await Promise.all([
      ShopModel.findById(input.shopId),
      publishedPlan(input.planVersionId),
    ]);
    if (!shop) throw new AppError(404, "Shop not found", "SHOP_NOT_FOUND");
    const s = await mongoose.startSession();
    try {
      let result: unknown;
      await s.withTransaction(async () => {
        if (
          await ShopSubscriptionModel.exists({
            shopId: shop._id,
            state: { $in: ["scheduled", "active", "cancel_scheduled"] },
          }).session(s)
        )
          throw new AppError(
            409,
            "Shop already has a current subscription",
            "SUBSCRIPTION_OVERLAP",
          );
        const state = input.startsAt > new Date() ? "scheduled" : "active";
        const created = await ShopSubscriptionModel.create(
          [
            {
              shopId: shop._id,
              state,
              planVersionId: plan._id,
              planSnapshot: {
                code: plan.code,
                version: plan.version,
                name: plan.name,
                billingInterval: plan.billingInterval,
                pricePaise: plan.pricePaise,
                currency: plan.currency,
                limits: plan.limits,
                features: plan.features,
              },
              startsAt: input.startsAt,
              renewsAt: input.renewsAt,
            },
          ],
          { session: s },
        );
        if (state === "active")
          await ShopModel.updateOne(
            { _id: shop._id },
            { $set: { planCode: plan.code } },
            { session: s },
          );
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId: input.shopId,
            action: "billing.subscription_assigned",
            targetType: "shop_subscription",
            targetId: created[0]!.id,
            metadata: { planCode: plan.code, planVersion: plan.version },
          },
          s,
        );
        result = created[0];
      });
      return result;
    } finally {
      await s.endSession();
    }
  },
  async subscriptionAction(
    id: string,
    input: {
      action: string;
      planVersionId?: string;
      effectiveAt?: Date;
      reason: string;
    },
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const s = await mongoose.startSession();
    try {
      let result: unknown;
      await s.withTransaction(async () => {
        const sub = await ShopSubscriptionModel.findById(id).session(s);
        if (!sub)
          throw new AppError(
            404,
            "Subscription not found",
            "SUBSCRIPTION_NOT_FOUND",
          );
        if (input.action === "schedule_plan_change") {
          if (!input.planVersionId || !input.effectiveAt)
            throw new AppError(
              400,
              "Plan and effective date required",
              "INVALID_SUBSCRIPTION_ACTION",
            );
          await publishedPlan(input.planVersionId);
          sub.pendingPlanVersionId = oid(input.planVersionId);
          sub.renewsAt = input.effectiveAt;
        } else if (input.action === "schedule_cancellation") {
          if (!input.effectiveAt)
            throw new AppError(
              400,
              "Cancellation date required",
              "INVALID_SUBSCRIPTION_ACTION",
            );
          sub.state = "cancel_scheduled";
          sub.cancelAt = input.effectiveAt;
        } else if (input.action === "cancel") {
          if (!["active", "cancel_scheduled", "scheduled"].includes(sub.state))
            throw new AppError(
              409,
              "Subscription cannot be cancelled",
              "INVALID_SUBSCRIPTION_TRANSITION",
            );
          sub.state = "cancelled";
          sub.endsAt = new Date();
        } else if (input.action === "expire") {
          if (!["active", "cancel_scheduled"].includes(sub.state))
            throw new AppError(
              409,
              "Subscription cannot expire",
              "INVALID_SUBSCRIPTION_TRANSITION",
            );
          sub.state = "expired";
          sub.endsAt = new Date();
        } else if (input.action === "correct") {
          sub.revision += 1;
        } else
          throw new AppError(
            400,
            "Unsupported action",
            "INVALID_SUBSCRIPTION_ACTION",
          );
        await sub.save({ session: s });
        if (input.action === "cancel" || input.action === "expire") {
          await ShopModel.updateOne(
            { _id: sub.shopId },
            { $set: { planCode: "free" } },
            { session: s },
          );
        }
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId: String(sub.shopId),
            action: `billing.subscription_${input.action}`,
            targetType: "shop_subscription",
            targetId: id,
            metadata: { reason: input.reason },
          },
          s,
        );
        result = sub;
      });
      return result;
    } finally {
      await s.endSession();
    }
  },
  async subscriptions(
    shopId: string,
    input: { limit: number; cursor?: string },
  ) {
    const items = await ShopSubscriptionModel.find({
      shopId: oid(shopId),
      ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}),
    })
      .sort({ _id: -1 })
      .limit(input.limit)
      .lean();
    return page(items, input.limit);
  },
  async subscriptionDirectory(input: { limit: number; cursor?: string | undefined; search?: string | undefined; state?: string | undefined; planCode?: string | undefined; from?: string | undefined; to?: string | undefined }) {
    let shopIds: Types.ObjectId[] | undefined;
    if (input.search) {
      const search = new RegExp(escapeRegex(input.search), "i");
      const shops = await ShopModel.find({ $or: [{ name: search }, { slug: search }] }).select("_id").limit(100).lean();
      shopIds = shops.map((shop) => shop._id);
      if (!shopIds.length) return { items: [], nextCursor: null };
    }
    const startsAt = input.from || input.to ? {
      ...(input.from ? { $gte: new Date(`${input.from}T00:00:00+05:30`) } : {}),
      ...(input.to ? { $lt: new Date(new Date(`${input.to}T00:00:00+05:30`).getTime() + 86_400_000) } : {}),
    } : undefined;
    const items = await ShopSubscriptionModel.find({
      ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}),
      ...(input.state ? { state: input.state } : {}),
      ...(input.planCode ? { "planSnapshot.code": input.planCode } : {}),
      ...(shopIds ? { shopId: { $in: shopIds } } : {}),
      ...(startsAt ? { startsAt } : {}),
    }).sort({ _id: -1 }).limit(input.limit).lean();
    const shops = await ShopModel.find({ _id: { $in: items.map((item) => item.shopId) } }).select("name slug status planCode").lean();
    const byId = new Map(shops.map((shop) => [String(shop._id), shop]));
    return page(items.map((item) => ({ ...item, shop: byId.get(String(item.shopId)) ?? null })), input.limit);
  },
  async subscription(id: string) {
    const subscription = await ShopSubscriptionModel.findById(id).lean();
    if (!subscription) throw new AppError(404, "Subscription not found", "SUBSCRIPTION_NOT_FOUND");
    const [shop, pendingPlan] = await Promise.all([
      ShopModel.findById(subscription.shopId).select("name slug status planCode").lean(),
      subscription.pendingPlanVersionId ? PlanVersionModel.findById(subscription.pendingPlanVersionId).lean() : null,
    ]);
    return { subscription, shop, pendingPlan };
  },
  async platformOverview() {
    const [ledgerTotals, invoices, payments, accounts, recent] = await Promise.all([
      BillingLedgerEntryModel.aggregate<{ _id: { entryType: string; direction: "debit" | "credit" }; amountPaise: number; count: number }>([{ $group: { _id: { entryType: "$entryType", direction: "$direction" }, amountPaise: { $sum: "$amountPaise" }, count: { $sum: 1 } } }]),
      BillingInvoiceModel.aggregate<{ _id: null; totalPaise: number; paidPaise: number; outstandingPaise: number; count: number }>([{ $match: { status: { $ne: "void" } } }, { $group: { _id: null, totalPaise: { $sum: "$totalPaise" }, paidPaise: { $sum: "$paidPaise" }, outstandingPaise: { $sum: "$outstandingPaise" }, count: { $sum: 1 } } }]),
      PlatformBillingPaymentModel.aggregate<{ _id: null; amountPaise: number; count: number }>([{ $match: { status: "verified" } }, { $group: { _id: null, amountPaise: { $sum: "$amountPaise" }, count: { $sum: 1 } } }]),
      BillingLedgerEntryModel.aggregate<{ _id: unknown; balancePaise: number }>([{ $group: { _id: "$shopId", balancePaise: { $sum: { $cond: [{ $eq: ["$direction", "debit"] }, "$amountPaise", { $multiply: ["$amountPaise", -1] }] } } } }]),
      BillingLedgerEntryModel.find().sort({ _id: -1 }).limit(10).lean(),
    ]);
    const total = (entryType: string, direction: "debit" | "credit") => ledgerTotals.find((item) => item._id.entryType === entryType && item._id.direction === direction)?.amountPaise ?? 0;
    const recentShops = await shopSummaries(recent.map((item) => item.shopId));
    const subscriptionChargesPaise = total("subscription_charge", "debit"); const dailyFeesPaise = total("daily_fee", "debit"); const commissionChargesPaise = total("commission", "debit");
    return { assessedCharges: { totalPaise: subscriptionChargesPaise + dailyFeesPaise + commissionChargesPaise, subscriptionChargesPaise, dailyFeesPaise, commissionChargesPaise }, adjustments: { debitsPaise: total("adjustment", "debit"), creditsPaise: total("adjustment", "credit") + total("credit", "credit") + total("reversal", "credit") }, statements: invoices[0] ?? { totalPaise: 0, paidPaise: 0, outstandingPaise: 0, count: 0 }, verifiedPayments: payments[0] ?? { amountPaise: 0, count: 0 }, accounts: { total: accounts.length, outstanding: accounts.filter((item) => item.balancePaise > 0).length, credit: accounts.filter((item) => item.balancePaise < 0).length, settled: accounts.filter((item) => item.balancePaise === 0).length, netOutstandingPaise: accounts.reduce((sum, item) => sum + item.balancePaise, 0) }, recognizedPlatformRevenuePaise: null, recentActivity: recent.map((item) => ({ ...item, shop: recentShops.get(String(item.shopId)) ?? null })) };
  },
  async accounts(input: { limit: number; cursor?: string | undefined; search?: string | undefined; planCode?: string | undefined; balance?: string | undefined }) {
    const search = input.search ? new RegExp(escapeRegex(input.search), "i") : undefined;
    const shops = await ShopModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.planCode ? { planCode: input.planCode } : {}), ...(search ? { $or: [{ name: search }, { slug: search }] } : {}) }).select("name slug status planCode createdAt").sort({ _id: -1 }).limit(input.limit).lean();
    const ids = shops.map((shop) => shop._id);
    const [balances, subscriptions, invoices] = await Promise.all([
      BillingLedgerEntryModel.aggregate<{ _id: unknown; debitPaise: number; creditPaise: number; lastActivityAt: Date }>([{ $match: { shopId: { $in: ids } } }, { $group: { _id: "$shopId", debitPaise: { $sum: { $cond: [{ $eq: ["$direction", "debit"] }, "$amountPaise", 0] } }, creditPaise: { $sum: { $cond: [{ $eq: ["$direction", "credit"] }, "$amountPaise", 0] } }, lastActivityAt: { $max: "$occurredAt" } } }]),
      ShopSubscriptionModel.find({ shopId: { $in: ids }, state: { $in: ["scheduled", "active", "cancel_scheduled"] } }).select("shopId state planSnapshot startsAt renewsAt").lean(),
      BillingInvoiceModel.aggregate<{ _id: unknown; outstandingPaise: number }>([{ $match: { shopId: { $in: ids }, status: { $ne: "void" } } }, { $group: { _id: "$shopId", outstandingPaise: { $sum: "$outstandingPaise" } } }]),
    ]);
    const byBalance = new Map(balances.map((item) => [String(item._id), item])); const bySub = new Map(subscriptions.map((item) => [String(item.shopId), item])); const byInvoice = new Map(invoices.map((item) => [String(item._id), item.outstandingPaise]));
    const items = shops.map((shop) => { const value = byBalance.get(String(shop._id)); const debitPaise = value?.debitPaise ?? 0; const creditPaise = value?.creditPaise ?? 0; return { _id: shop._id, shop, subscription: bySub.get(String(shop._id)) ?? null, assessedPaise: debitPaise, creditsAndPaymentsPaise: creditPaise, balancePaise: debitPaise - creditPaise, statementOutstandingPaise: byInvoice.get(String(shop._id)) ?? 0, lastActivityAt: value?.lastActivityAt ?? null }; }).filter((item) => !input.balance || (input.balance === "outstanding" ? item.balancePaise > 0 : input.balance === "credit" ? item.balancePaise < 0 : item.balancePaise === 0));
    return page(items, input.limit);
  },
  async account(shopId: string) {
    const shop = await ShopModel.findById(shopId).select("name slug status planCode createdAt").lean(); if (!shop) throw new AppError(404, "Shop not found", "SHOP_NOT_FOUND");
    const [overview, payments] = await Promise.all([this.overview(shopId), PlatformBillingPaymentModel.find({ shopId: oid(shopId) }).sort({ _id: -1 }).limit(20).lean()]);
    return { shop, ...overview, payments };
  },
  async ledgerDirectory(input: { limit: number; cursor?: string | undefined; shopId?: string | undefined; entryType?: string | undefined; direction?: string | undefined; reference?: string | undefined; from?: string | undefined; to?: string | undefined }) {
    const occurredAt = istRange(input.from, input.to); const reference = input.reference ? new RegExp(escapeRegex(input.reference), "i") : undefined;
    const items = await BillingLedgerEntryModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.shopId ? { shopId: oid(input.shopId) } : {}), ...(input.entryType ? { entryType: input.entryType } : {}), ...(input.direction ? { direction: input.direction } : {}), ...(reference ? { referenceKey: reference } : {}), ...(occurredAt ? { occurredAt } : {}) }).sort({ _id: -1 }).limit(input.limit).lean();
    const shops = await shopSummaries(items.map((item) => item.shopId)); return page(items.map((item) => ({ ...item, shop: shops.get(String(item.shopId)) ?? null })), input.limit);
  },
  async invoiceDirectory(input: { limit: number; cursor?: string | undefined; shopId?: string | undefined; search?: string | undefined; status?: string | undefined; documentKind?: string | undefined; from?: string | undefined; to?: string | undefined }) {
    let shopIds: Types.ObjectId[] | undefined; if (input.search) { const regex = new RegExp(escapeRegex(input.search), "i"); const shops = await ShopModel.find({ $or: [{ name: regex }, { slug: regex }] }).select("_id").limit(100).lean(); shopIds = shops.map((shop) => shop._id); if (!shopIds.length) return { items: [], nextCursor: null }; }
    const periodStart = istRange(input.from, input.to); const items = await BillingInvoiceModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.shopId ? { shopId: oid(input.shopId) } : shopIds ? { shopId: { $in: shopIds } } : {}), ...(input.status ? { status: input.status } : {}), ...(input.documentKind ? { documentKind: input.documentKind } : {}), ...(periodStart ? { periodStart } : {}) }).sort({ _id: -1 }).limit(input.limit).lean(); const shops = await shopSummaries(items.map((item) => item.shopId)); return page(items.map((item) => ({ ...item, shop: shops.get(String(item.shopId)) ?? null })), input.limit);
  },
  async invoice(id: string) {
    const invoice = await BillingInvoiceModel.findById(id).lean(); if (!invoice) throw new AppError(404, "Billing statement not found", "INVOICE_NOT_FOUND");
    const [shop, payments, ledgerEntries] = await Promise.all([ShopModel.findById(invoice.shopId).select("name slug status planCode").lean(), PlatformBillingPaymentModel.find({ invoiceId: invoice._id }).sort({ _id: -1 }).lean(), BillingLedgerEntryModel.find({ _id: { $in: invoice.lineItems.map((line) => line.ledgerEntryId) } }).lean()]);
    return { invoice, shop, payments, ledgerEntries };
  },
  async dailyFeeDirectory(input: { limit: number; cursor?: string | undefined; shopId?: string | undefined; from?: string | undefined; to?: string | undefined }) {
    const items = await DailyFeeAssessmentModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.shopId ? { shopId: oid(input.shopId) } : {}), ...(input.from || input.to ? { billingDate: { ...(input.from ? { $gte: input.from } : {}), ...(input.to ? { $lte: input.to } : {}) } } : {}) }).sort({ _id: -1 }).limit(input.limit).lean(); const shops = await shopSummaries(items.map((item) => item.shopId)); return page(items.map((item) => ({ ...item, shop: shops.get(String(item.shopId)) ?? null })), input.limit);
  },
  async commissionDirectory(input: { limit: number; cursor?: string | undefined; shopId?: string | undefined; from?: string | undefined; to?: string | undefined }) {
    const createdAt = istRange(input.from, input.to); const items = await CommissionAssessmentModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.shopId ? { shopId: oid(input.shopId) } : {}), ...(createdAt ? { createdAt } : {}) }).sort({ _id: -1 }).limit(input.limit).lean(); const shops = await shopSummaries(items.map((item) => item.shopId)); return page(items.map((item) => ({ ...item, shop: shops.get(String(item.shopId)) ?? null })), input.limit);
  },
  async paymentDirectory(input: { limit: number; cursor?: string | undefined; shopId?: string | undefined; method?: string | undefined; reference?: string | undefined }) {
    const reference = input.reference ? new RegExp(escapeRegex(input.reference), "i") : undefined; const items = await PlatformBillingPaymentModel.find({ ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}), ...(input.shopId ? { shopId: oid(input.shopId) } : {}), ...(input.method ? { method: input.method } : {}), ...(reference ? { reference } : {}) }).sort({ _id: -1 }).limit(input.limit).lean(); const shops = await shopSummaries(items.map((item) => item.shopId)); return page(items.map((item) => ({ ...item, shop: shops.get(String(item.shopId)) ?? null })), input.limit);
  },
  async configureDaily(input: { enabled: boolean; amountPaise?: number | undefined; eligibleSubscriptionStates: Array<"active" | "cancel_scheduled">; effectiveFrom: string }, actor: AuthPrincipal, audit: AuditContext) {
    const last = await DailyFeePolicyModel.findOne()
      .sort({ version: -1 })
      .lean();
    const p = await DailyFeePolicyModel.create({
      ...input,
      version: (last?.version ?? 0) + 1,
      currency: "INR",
    });
    await recordAuditEvent({
      ...audit,
      actor,
      action: "billing.daily_fee_policy_created",
      targetType: "daily_fee_policy",
      targetId: p.id,
      metadata: { version: p.version, enabled: p.enabled },
    });
    return p;
  },
  async configureCommission(
    input: { enabled: boolean; rateBps?: number | undefined; basis?: "verified_collection" | undefined; paymentMethods: Array<"cashfree_upi" | "direct_upi" | "razorpay">; refundTreatment?: "proportional_reversal" | undefined; effectiveFrom: Date },
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const last = await CommissionPolicyModel.findOne()
      .sort({ version: -1 })
      .lean();
    const p = await CommissionPolicyModel.create({
      ...input,
      version: (last?.version ?? 0) + 1,
    });
    await recordAuditEvent({
      ...audit,
      actor,
      action: "billing.commission_policy_created",
      targetType: "commission_policy",
      targetId: p.id,
      metadata: { version: p.version, enabled: p.enabled },
    });
    return p;
  },
  async postAdjustment(input: { shopId: string; direction: "debit" | "credit"; amountPaise: number; referenceKey: string; description: string }, actor: AuthPrincipal, audit: AuditContext) {
    const s = await mongoose.startSession();
    try {
      let e: Awaited<ReturnType<typeof ledger>> | undefined;
      await s.withTransaction(async () => {
        e = await ledger(
          {
            ...input,
            entryType: "adjustment",
            sourceType: "manual_adjustment",
            description: input.description,
          },
          s,
        );
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId: input.shopId,
            action: "billing.adjustment_posted",
            targetType: "billing_ledger_entry",
            targetId: e.id,
            metadata: {
              direction: input.direction,
              amountPaise: input.amountPaise,
            },
          },
          s,
        );
      });
      return e;
    } finally {
      await s.endSession();
    }
  },
  async ledger(shopId: string, input: { limit: number; cursor?: string }) {
    const items = await BillingLedgerEntryModel.find({
      shopId: oid(shopId),
      ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}),
    })
      .sort({ _id: -1 })
      .limit(input.limit)
      .lean();
    return {
      ...page(items, input.limit),
      outstandingBalancePaise: await balance(shopId),
    };
  },
  async generateInvoice(
    input: { shopId: string; periodStart: Date; periodEnd: Date },
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const shop = await ShopModel.findById(input.shopId).lean();
    if (!shop) throw new AppError(404, "Shop not found", "SHOP_NOT_FOUND");
    if (
      await BillingInvoiceModel.exists({
        shopId: shop._id,
        status: { $ne: "void" },
        periodStart: { $lt: input.periodEnd },
        periodEnd: { $gt: input.periodStart },
      })
    ) {
      throw new AppError(
        409,
        "Billing period overlaps an existing statement",
        "BILLING_PERIOD_OVERLAP",
      );
    }
    const entries = await BillingLedgerEntryModel.find({
      shopId: shop._id,
      occurredAt: { $gte: input.periodStart, $lt: input.periodEnd },
    })
      .sort({ occurredAt: 1 })
      .lean();
    if (!entries.length)
      throw new AppError(
        409,
        "No billable ledger entries in period",
        "NO_INVOICE_LINES",
      );
    const invoiceId = new Types.ObjectId();
    const subtotal = entries.reduce(
      (n, e) => n + (e.direction === "debit" ? e.amountPaise : -e.amountPaise),
      0,
    );
    if (subtotal <= 0)
      throw new AppError(
        409,
        "Billing period has no positive amount due",
        "NO_AMOUNT_DUE",
      );
    const number = `EST-${input.periodStart.toISOString().slice(0, 7).replace("-", "")}-${invoiceId.toString().slice(-10).toUpperCase()}`;
    const inv = await BillingInvoiceModel.create({
      _id: invoiceId,
      shopId: shop._id,
      invoiceNumber: number,
      status: "issued",
      documentKind: "billing_statement",
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      lineItems: entries.map((e) => ({
        ledgerEntryId: e._id,
        description: e.description,
        amountPaise: e.direction === "debit" ? e.amountPaise : -e.amountPaise,
      })),
      subtotalPaise: subtotal,
      taxPaise: 0,
      totalPaise: subtotal,
      paidPaise: 0,
      outstandingPaise: subtotal,
      billingSnapshot: {
        name: shop.name,
        businessAddress: shop.businessAddress,
      },
      taxConfigurationFinalized: false,
      issuedAt: new Date(),
    });
    await recordAuditEvent({
      ...audit,
      actor,
      shopId: input.shopId,
      action: "billing.statement_generated",
      targetType: "billing_invoice",
      targetId: inv.id,
    });
    return inv;
  },
  async confirmPayment(input: { invoiceId: string; method: "manual_bank" | "manual_upi"; reference: string; amountPaise: number; evidenceNote: string }, actor: AuthPrincipal, audit: AuditContext) {
    const s = await mongoose.startSession();
    try {
      let result: unknown;
      await s.withTransaction(async () => {
        const inv = await BillingInvoiceModel.findById(input.invoiceId).session(
          s,
        );
        if (!inv)
          throw new AppError(404, "Invoice not found", "INVOICE_NOT_FOUND");
        if (inv.status !== "issued")
          throw new AppError(
            409,
            "Only an issued billing statement can be reconciled",
            "PLATFORM_STATEMENT_NOT_ISSUED",
          );
        if (input.amountPaise !== inv.outstandingPaise)
          throw new AppError(
            409,
            "Partial or excess platform payments are not supported",
            "PLATFORM_PAYMENT_AMOUNT_MISMATCH",
          );
        const e = await ledger(
          {
            shopId: inv.shopId,
            entryType: "payment_received",
            direction: "credit",
            amountPaise: input.amountPaise,
            referenceKey: `platform-payment:${input.method}:${input.reference}`,
            sourceType: "platform_payment",
            sourceId: inv.id,
            description: `Verified platform billing payment ${input.reference}`,
          },
          s,
        );
        const p = await PlatformBillingPaymentModel.create(
          [
            {
              shopId: inv.shopId,
              invoiceId: inv._id,
              method: input.method,
              reference: input.reference,
              amountPaise: input.amountPaise,
              status: "verified",
              verifiedBy: actor.subject,
              verifiedAt: new Date(),
              evidenceNote: input.evidenceNote,
              ledgerEntryId: e._id,
            },
          ],
          { session: s },
        );
        inv.paidPaise = inv.totalPaise;
        inv.outstandingPaise = 0;
        inv.status = "paid";
        inv.paidAt = new Date();
        await inv.save({ session: s });
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId: String(inv.shopId),
            action: "billing.payment_verified",
            targetType: "platform_billing_payment",
            targetId: p[0]!.id,
            metadata: { amountPaise: input.amountPaise },
          },
          s,
        );
        result = p[0];
      });
      return result;
    } finally {
      await s.endSession();
    }
  },
  async invoices(shopId: string, input: { limit: number; cursor?: string }) {
    const items = await BillingInvoiceModel.find({
      shopId: oid(shopId),
      ...(input.cursor ? { _id: { $lt: oid(input.cursor) } } : {}),
    })
      .sort({ _id: -1 })
      .limit(input.limit)
      .lean();
    return page(items, input.limit);
  },
  async overview(shopId: string) {
    const [subscription, ledgerData, invoices, daily, commissions] =
      await Promise.all([
        ShopSubscriptionModel.findOne({
          shopId: oid(shopId),
          state: { $in: ["scheduled", "active", "cancel_scheduled"] },
        }).lean(),
        this.ledger(shopId, { limit: 20 }),
        BillingInvoiceModel.find({ shopId: oid(shopId) })
          .sort({ _id: -1 })
          .limit(20)
          .lean(),
        DailyFeeAssessmentModel.aggregate([
          { $match: { shopId: oid(shopId) } },
          {
            $group: {
              _id: null,
              totalPaise: { $sum: "$amountPaise" },
              count: { $sum: 1 },
            },
          },
        ]),
        CommissionAssessmentModel.aggregate([
          { $match: { shopId: oid(shopId) } },
          {
            $group: {
              _id: null,
              assessedPaise: { $sum: "$assessedPaise" },
              reversedPaise: { $sum: "$reversedPaise" },
            },
          },
        ]),
      ]);
    return {
      subscription,
      ledger: ledgerData,
      invoices,
      dailyFees: daily[0] ?? { totalPaise: 0, count: 0 },
      commissions: commissions[0] ?? { assessedPaise: 0, reversedPaise: 0 },
    };
  },
};

export async function assessDailyFees(billingDate: string) {
  const policy = await DailyFeePolicyModel.findOne({
    enabled: true,
    effectiveFrom: { $lte: billingDate },
  })
    .sort({ version: -1 })
    .lean();
  if (
    !policy ||
    !policy.amountPaise ||
    !policy.eligibleSubscriptionStates.length
  )
    return { assessed: 0, disabled: true };
  const subs = await ShopSubscriptionModel.find({
    state: { $in: policy.eligibleSubscriptionStates },
  })
    .select("shopId")
    .lean();
  let assessed = 0;
  for (const sub of subs) {
    const s = await mongoose.startSession();
    try {
      await s.withTransaction(async () => {
        if (
          await DailyFeeAssessmentModel.exists({
            shopId: sub.shopId,
            feeType: "platform_daily",
            billingDate,
          }).session(s)
        )
          return;
        const e = await ledger(
          {
            shopId: sub.shopId,
            entryType: "daily_fee",
            direction: "debit",
            amountPaise: policy.amountPaise,
            referenceKey: `daily:${policy.version}:${billingDate}`,
            sourceType: "daily_fee",
            description: `Platform daily fee ${billingDate}`,
            policySnapshot: { version: policy.version },
          },
          s,
        );
        await DailyFeeAssessmentModel.create(
          [
            {
              shopId: sub.shopId,
              billingDate,
              feeType: "platform_daily",
              policyVersion: policy.version,
              amountPaise: policy.amountPaise,
              ledgerEntryId: e._id,
            },
          ],
          { session: s },
        );
        assessed++;
      });
    } catch (e: unknown) {
      if (!isDuplicateKey(e)) throw e;
    } finally {
      await s.endSession();
    }
  }
  return { assessed, disabled: false };
}
export async function assessCommissions() {
  const policy = await CommissionPolicyModel.findOne({
    enabled: true,
    effectiveFrom: { $lte: new Date() },
  })
    .sort({ version: -1 })
    .lean();
  if (
    !policy ||
    policy.rateBps === undefined ||
    !policy.basis ||
    !policy.refundTreatment
  )
    return { assessed: 0, disabled: true };
  const txs = await PaymentTransactionModel.aggregate([
    {
      $match: {
        type: { $in: ["payment_success", "manual_approval"] },
        occurredAt: { $gte: policy.effectiveFrom },
      },
    },
    { $sort: { occurredAt: 1, _id: 1 } },
    { $group: { _id: "$orderId", tx: { $first: "$$ROOT" } } },
    {
      $lookup: {
        from: "paymentattempts",
        localField: "tx.attemptId",
        foreignField: "_id",
        as: "attempt",
      },
    },
    { $unwind: "$attempt" },
    { $match: { "attempt.method": { $in: policy.paymentMethods } } },
  ]);
  let assessed = 0;
  for (const row of txs) {
    const amount = Math.round((row.tx.amountPaise * policy.rateBps) / 10000);
    if (amount < 1) continue;
    const s = await mongoose.startSession();
    try {
      await s.withTransaction(async () => {
        if (
          await CommissionAssessmentModel.exists({
            shopId: row.tx.shopId,
            orderId: row._id,
            policyVersion: policy.version,
          }).session(s)
        )
          return;
        const e = await ledger(
          {
            shopId: row.tx.shopId,
            entryType: "commission",
            direction: "debit",
            amountPaise: amount,
            referenceKey: `commission:${policy.version}:${row._id}`,
            sourceType: "order_commission",
            sourceId: String(row._id),
            description: `Commission for order ${row._id}`,
            policySnapshot: {
              version: policy.version,
              rateBps: policy.rateBps,
              basis: policy.basis,
            },
          },
          s,
        );
        await CommissionAssessmentModel.create(
          [
            {
              shopId: row.tx.shopId,
              orderId: row._id,
              paymentTransactionId: row.tx._id,
              policyVersion: policy.version,
              basisAmountPaise: row.tx.amountPaise,
              rateBps: policy.rateBps,
              assessedPaise: amount,
              ledgerEntryId: e._id,
            },
          ],
          { session: s },
        );
        assessed++;
      });
    } catch (e: unknown) {
      if (!isDuplicateKey(e)) throw e;
    } finally {
      await s.endSession();
    }
  }
  return { assessed, disabled: false };
}

/** Credits only the proportional commission attributable to immutable successful refund evidence. */
export async function reconcileCommissionRefunds() {
  const assessments = await CommissionAssessmentModel.find({
    $expr: { $lt: ["$reversedPaise", "$assessedPaise"] },
  }).lean();
  let reversed = 0;
  for (const assessment of assessments) {
    const refunds = await RefundTransactionModel.aggregate<{
      amountPaise: number;
    }>([
      {
        $match: {
          shopId: assessment.shopId,
          orderId: assessment.orderId,
          type: { $in: ["provider_succeeded", "manual_succeeded"] },
        },
      },
      { $sort: { occurredAt: 1, _id: 1 } },
      {
        $group: {
          _id: "$refundRequestId",
          amountPaise: { $first: "$amountPaise" },
        },
      },
    ]);
    const refundedBasis = refunds.reduce(
      (sum, row) => sum + row.amountPaise,
      0,
    );
    const target = Math.min(
      assessment.assessedPaise,
      Math.round(
        (assessment.assessedPaise *
          Math.min(refundedBasis, assessment.basisAmountPaise)) /
          assessment.basisAmountPaise,
      ),
    );
    const delta = target - assessment.reversedPaise;
    if (delta < 1) continue;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await CommissionAssessmentModel.findOne({
          _id: assessment._id,
          reversedPaise: assessment.reversedPaise,
        }).session(session);
        if (!current) return;
        await ledger(
          {
            shopId: assessment.shopId,
            entryType: "reversal",
            direction: "credit",
            amountPaise: delta,
            referenceKey: `commission-refund:${assessment._id}:${target}`,
            sourceType: "commission_refund_reversal",
            sourceId: String(assessment._id),
            description: `Commission reversal for refunded order ${assessment.orderId}`,
            policySnapshot: {
              policyVersion: assessment.policyVersion,
              refundedBasisPaise: refundedBasis,
            },
          },
          session,
        );
        current.reversedPaise = target;
        await current.save({ session });
        reversed++;
      });
    } finally {
      await session.endSession();
    }
  }
  return { reversed };
}

/** Applies scheduled state changes only; renewal charging remains disabled until policy is approved. */
export async function processSubscriptionTransitions(now: Date) {
  let activated = 0,
    cancelled = 0,
    expired = 0,
    planChanges = 0;
  const scheduled = await ShopSubscriptionModel.find({
    state: "scheduled",
    startsAt: { $lte: now },
  }).select("_id");
  for (const item of scheduled) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const sub = await ShopSubscriptionModel.findOneAndUpdate(
          { _id: item._id, state: "scheduled" },
          { $set: { state: "active" } },
          { new: true, session },
        );
        if (!sub?.planSnapshot) return;
        await ShopModel.updateOne(
          { _id: sub.shopId },
          { $set: { planCode: sub.planSnapshot.code } },
          { session },
        );
        activated++;
      });
    } finally {
      await session.endSession();
    }
  }
  const changes = await ShopSubscriptionModel.find({
    state: { $in: ["active", "cancel_scheduled"] },
    pendingPlanVersionId: { $exists: true },
    renewsAt: { $lte: now },
  }).select("_id pendingPlanVersionId");
  for (const item of changes) {
    const plan = await PlanVersionModel.findById(
      item.pendingPlanVersionId,
    ).lean();
    if (!plan) continue;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const sub = await ShopSubscriptionModel.findOne({
          _id: item._id,
          pendingPlanVersionId: item.pendingPlanVersionId,
        }).session(session);
        if (!sub) return;
        sub.planVersionId = plan._id;
        sub.planSnapshot = {
          code: plan.code,
          version: plan.version,
          name: plan.name,
          billingInterval: plan.billingInterval,
          pricePaise: plan.pricePaise,
          currency: plan.currency,
          limits: plan.limits,
          features: plan.features,
        };
        sub.set("pendingPlanVersionId", undefined);
        sub.revision += 1;
        await sub.save({ session });
        await ShopModel.updateOne(
          { _id: sub.shopId },
          { $set: { planCode: plan.code } },
          { session },
        );
        planChanges++;
      });
    } finally {
      await session.endSession();
    }
  }
  const terminal = await ShopSubscriptionModel.find({
    $or: [
      { state: "cancel_scheduled", cancelAt: { $lte: now } },
      { state: "active", endsAt: { $lte: now } },
    ],
  }).select("_id state shopId");
  for (const item of terminal) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const nextState = item.state === "cancel_scheduled" ? "cancelled" : "expired";
        const sub = await ShopSubscriptionModel.findOneAndUpdate(
          { _id: item._id, state: item.state },
          { $set: { state: nextState, endsAt: now } },
          { new: true, session },
        );
        if (!sub) return;
        await ShopModel.updateOne(
          { _id: sub.shopId },
          { $set: { planCode: "free" } },
          { session },
        );
        if (nextState === "cancelled") cancelled++;
        else expired++;
      });
    } finally {
      await session.endSession();
    }
  }
  return { activated, planChanges, cancelled, expired, renewalsCharged: 0 };
}
