import request from "supertest";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { PlatformAdminModel } from "../src/modules/auth/platform-admin.model.js";
import { createAuthSession } from "../src/modules/auth/session.service.js";
import { ShopMemberModel } from "../src/modules/auth/shop-member.model.js";
import {
  BillingInvoiceModel,
  BillingLedgerEntryModel,
  CommissionAssessmentModel,
  DailyFeeAssessmentModel,
  PlanVersionModel,
  ShopSubscriptionModel,
} from "../src/modules/billing/billing.model.js";
import {
  assessCommissions,
  assessDailyFees,
  processSubscriptionTransitions,
  reconcileCommissionRefunds,
} from "../src/modules/billing/billing.service.js";
import {
  PaymentAttemptModel,
  PaymentTransactionModel,
} from "../src/modules/payments/payment.model.js";
import { RefundTransactionModel } from "../src/modules/refunds/refund.model.js";
import { ShopModel } from "../src/modules/shops/shop.model.js";

let sequence = 0;
const plan = {
  code: "premium",
  name: "Premium",
  billingInterval: "monthly",
  pricePaise: 12345,
  limits: {
    publishedProducts: 100,
    imagesPerProduct: 10,
    variantsPerProduct: 20,
  },
  features: {
    productVideo: true,
    advancedReporting: true,
    premiumThemes: false,
    csvImportExport: false,
  },
};
async function platformToken() {
  const email = `billing-${++sequence}@estore.test`;
  await PlatformAdminModel.create({
    emailNormalized: email,
    passwordHash: await hashPassword("StrongPassword123!"),
    displayName: "Billing Admin",
    emailVerifiedAt: new Date(),
  });
  return String(
    (
      await request(app)
        .post("/api/v1/platform/auth/login")
        .send({ email, password: "StrongPassword123!" })
    ).body.data.accessToken,
  );
}
async function shopFixture() {
  const shop = await ShopModel.create({
    name: `Billing ${sequence}`,
    slug: `billing-${sequence}-${new Types.ObjectId().toString().slice(-5)}`,
    status: "active",
    planCode: "free",
  });
  const owner = await ShopMemberModel.create({
    shopId: shop._id,
    emailNormalized: `owner-${shop.slug}@test.com`,
    passwordHash: await hashPassword("StrongPassword123!"),
    displayName: "Owner",
    role: "shop_owner",
  });
  return { shop, owner };
}

describe("Phase 8 Milestone 2 platform billing", () => {
  it("enforces Super Admin plan RBAC and immutable published versions", async () => {
    const token = await platformToken();
    const { shop, owner } = await shopFixture();
    const ownerToken = (
      await createAuthSession({
        domain: "shop_member",
        subjectId: owner.id,
        shopId: shop.id,
        role: "shop_owner",
      })
    ).accessToken;
    expect(
      (await request(app).post("/api/v1/platform/billing/plans").send(plan))
        .status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/v1/platform/billing/plans")
          .set("authorization", `Bearer ${ownerToken}`)
          .send(plan)
      ).status,
    ).toBe(403);
    const created = await request(app)
      .post("/api/v1/platform/billing/plans")
      .set("authorization", `Bearer ${token}`)
      .send(plan);
    expect(created.status).toBe(201);
    expect(created.body.data.version).toBe(1);
    expect(
      (
        await request(app)
          .post(
            `/api/v1/platform/billing/plans/${created.body.data._id}/publish`,
          )
          .set("authorization", `Bearer ${token}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/v1/platform/billing/plans/${created.body.data._id}`)
          .set("authorization", `Bearer ${token}`)
          .send({ name: "Changed" })
      ).status,
    ).toBe(409);
  });
  it("snapshots subscriptions, prevents overlap and applies deterministic scheduled transitions", async () => {
    const token = await platformToken();
    const { shop } = await shopFixture();
    const auth = { authorization: `Bearer ${token}` };
    const draft = await request(app)
      .post("/api/v1/platform/billing/plans")
      .set(auth)
      .send(plan);
    await request(app)
      .post(`/api/v1/platform/billing/plans/${draft.body.data._id}/publish`)
      .set(auth);
    const start = new Date(Date.now() + 60_000);
    const assigned = await request(app)
      .post("/api/v1/platform/billing/subscriptions")
      .set(auth)
      .send({
        shopId: shop.id,
        planVersionId: draft.body.data._id,
        startsAt: start.toISOString(),
      });
    expect(assigned.status).toBe(201);
    expect(assigned.body.data.state).toBe("scheduled");
    expect(
      (
        await request(app)
          .post("/api/v1/platform/billing/subscriptions")
          .set(auth)
          .send({
            shopId: shop.id,
            planVersionId: draft.body.data._id,
            startsAt: start.toISOString(),
          })
      ).status,
    ).toBe(409);
    expect(
      (await processSubscriptionTransitions(new Date(start.getTime() + 1)))
        .activated,
    ).toBe(1);
    expect((await ShopModel.findById(shop._id).lean())?.planCode).toBe(
      "premium",
    );
    expect(
      (await ShopSubscriptionModel.findById(assigned.body.data._id).lean())
        ?.planSnapshot?.pricePaise,
    ).toBe(12345);
  });
  it("keeps unconfigured fees disabled and assesses configured daily fees exactly once", async () => {
    expect(await assessDailyFees("2026-11-18")).toEqual({
      assessed: 0,
      disabled: true,
    });
    const token = await platformToken();
    const { shop } = await shopFixture();
    const published = await PlanVersionModel.create({
      ...plan,
      version: 1,
      status: "published",
    });
    await ShopSubscriptionModel.create({
      shopId: shop._id,
      state: "active",
      planVersionId: published._id,
      planSnapshot: { ...plan, version: 1, currency: "INR" },
      startsAt: new Date(),
    });
    const configured = await request(app)
      .post("/api/v1/platform/billing/policies/daily-fees")
      .set("authorization", `Bearer ${token}`)
      .send({
        enabled: true,
        amountPaise: 75,
        eligibleSubscriptionStates: ["active"],
        effectiveFrom: "2026-11-01",
      });
    expect(configured.status).toBe(201);
    const results = await Promise.all([
      assessDailyFees("2026-11-18"),
      assessDailyFees("2026-11-18"),
    ]);
    expect(results.reduce((sum, value) => sum + value.assessed, 0)).toBe(1);
    expect(
      await DailyFeeAssessmentModel.countDocuments({ shopId: shop._id }),
    ).toBe(1);
    expect(
      await BillingLedgerEntryModel.countDocuments({
        shopId: shop._id,
        entryType: "daily_fee",
      }),
    ).toBe(1);
  });
  it("assesses verified collections once and reverses proportional commission once after refunds", async () => {
    const token = await platformToken();
    const { shop } = await shopFixture();
    const orderId = new Types.ObjectId();
    const attempt = await PaymentAttemptModel.create({
      shopId: shop._id,
      customerId: new Types.ObjectId(),
      orderId,
      method: "cashfree_upi",
      provider: "cashfree",
      status: "succeeded",
      amountPaise: 10000,
      currency: "INR",
      idempotencyKey: `billing-${sequence}`,
    });
    await PaymentTransactionModel.create({
      shopId: shop._id,
      orderId,
      attemptId: attempt._id,
      provider: "cashfree",
      providerTransactionId: `bill-pay-${sequence}`,
      type: "payment_success",
      amountPaise: 10000,
      currency: "INR",
      evidenceHash: "verified",
      occurredAt: new Date(),
    });
    await request(app)
      .post("/api/v1/platform/billing/policies/commissions")
      .set("authorization", `Bearer ${token}`)
      .send({
        enabled: true,
        rateBps: 250,
        basis: "verified_collection",
        paymentMethods: ["cashfree_upi"],
        refundTreatment: "proportional_reversal",
        effectiveFrom: new Date(Date.now() - 1000).toISOString(),
      });
    expect((await assessCommissions()).assessed).toBe(1);
    expect((await assessCommissions()).assessed).toBe(0);
    expect(
      (await CommissionAssessmentModel.findOne({ orderId }).lean())
        ?.assessedPaise,
    ).toBe(250);
    await RefundTransactionModel.create({
      shopId: shop._id,
      orderId,
      refundRequestId: new Types.ObjectId(),
      provider: "cashfree",
      providerTransactionId: `bill-refund-${sequence}`,
      type: "provider_succeeded",
      amountPaise: 4000,
      currency: "INR",
      evidenceHash: "refund",
      occurredAt: new Date(),
    });
    expect((await reconcileCommissionRefunds()).reversed).toBe(1);
    expect((await reconcileCommissionRefunds()).reversed).toBe(0);
    expect(
      (await CommissionAssessmentModel.findOne({ orderId }).lean())
        ?.reversedPaise,
    ).toBe(100);
  });
  it("exposes tenant-scoped read-only billing and reconciles exact manual platform payments", async () => {
    const token = await platformToken();
    const first = await shopFixture();
    const second = await shopFixture();
    const auth = { authorization: `Bearer ${token}` };
    await request(app)
      .post("/api/v1/platform/billing/adjustments")
      .set(auth)
      .send({
        shopId: first.shop.id,
        direction: "debit",
        amountPaise: 500,
        referenceKey: `manual:${sequence}:charge`,
        description: "Approved manual charge",
      });
    const invoice = await request(app)
      .post("/api/v1/platform/billing/invoices")
      .set(auth)
      .send({
        shopId: first.shop.id,
        periodStart: new Date(Date.now() - 60_000).toISOString(),
        periodEnd: new Date(Date.now() + 60_000).toISOString(),
      });
    expect(invoice.status).toBe(201);
    expect(invoice.body.data).toMatchObject({
      status: "issued",
      documentKind: "billing_statement",
      taxConfigurationFinalized: false,
      taxPaise: 0,
      outstandingPaise: 500,
    });
    const draft = await BillingInvoiceModel.create({
      shopId: first.shop._id,
      invoiceNumber: `EST-DRAFT-${sequence}`,
      status: "draft",
      documentKind: "billing_statement",
      periodStart: new Date(Date.now() + 172_800_000),
      periodEnd: new Date(Date.now() + 259_200_000),
      lineItems: [{ ledgerEntryId: new Types.ObjectId(), description: "Draft-only test line", amountPaise: 100 }],
      subtotalPaise: 100,
      taxPaise: 0,
      totalPaise: 100,
      paidPaise: 0,
      outstandingPaise: 100,
      taxConfigurationFinalized: false,
    });
    const draftPayment = await request(app)
      .post("/api/v1/platform/billing/payments/confirm")
      .set(auth)
      .send({ invoiceId: draft.id, method: "manual_bank", reference: `DRAFT-${sequence}`, amountPaise: 100, evidenceNote: "Must be rejected before issue" });
    expect(draftPayment.status).toBe(409);
    expect(draftPayment.body.error.code).toBe("PLATFORM_STATEMENT_NOT_ISSUED");
    expect(
      (
        await request(app)
          .post("/api/v1/platform/billing/payments/confirm")
          .set(auth)
          .send({
            invoiceId: invoice.body.data._id,
            method: "manual_upi",
            reference: `UTR-${sequence}`,
            amountPaise: 400,
            evidenceNote: "Bank evidence checked",
          })
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app)
          .post("/api/v1/platform/billing/payments/confirm")
          .set(auth)
          .send({
            invoiceId: invoice.body.data._id,
            method: "manual_upi",
            reference: `UTR-${sequence}`,
            amountPaise: 500,
            evidenceNote: "Bank evidence checked",
          })
      ).status,
    ).toBe(201);
    expect(
      (await BillingInvoiceModel.findById(invoice.body.data._id).lean())?.status,
    ).toBe("paid");
    const ownerToken = (
      await createAuthSession({
        domain: "shop_member",
        subjectId: first.owner.id,
        shopId: first.shop.id,
        role: "shop_owner",
      })
    ).accessToken;
    const tenant = await request(app)
      .get("/api/v1/tenant/admin/billing/ledger")
      .set("host", `${first.shop.slug}.localhost`)
      .set("authorization", `Bearer ${ownerToken}`);
    expect(tenant.status).toBe(200);
    expect(
      tenant.body.data.items.every(
        (entry: { shopId: string }) => entry.shopId === first.shop.id,
      ),
    ).toBe(true);
    expect(
      await BillingLedgerEntryModel.countDocuments({ shopId: second.shop._id }),
    ).toBe(0);
  });
  it("provides filtered Super Admin plan and subscription read models without changing pricing snapshots", async () => {
    const token = await platformToken();
    const { shop } = await shopFixture();
    const auth = { authorization: `Bearer ${token}` };
    const draft = await request(app).post("/api/v1/platform/billing/plans").set(auth).send({ ...plan, code: "directory-premium", name: "Directory Premium" });
    const published = await request(app).post(`/api/v1/platform/billing/plans/${draft.body.data._id}/publish`).set(auth);
    const assigned = await request(app).post("/api/v1/platform/billing/subscriptions").set(auth).send({ shopId: shop.id, planVersionId: published.body.data._id, startsAt: new Date(Date.now() - 60_000).toISOString() });
    expect(assigned.status).toBe(201);
    const nextDraft = await request(app).post("/api/v1/platform/billing/plans").set(auth).send({ ...plan, code: "directory-premium", name: "Directory Premium v2", pricePaise: 99999 });
    expect(nextDraft.body.data.version).toBe(2);
    expect((await request(app).get("/api/v1/platform/billing/subscriptions?state=active&planCode=directory-premium&search=Billing")).status).toBe(401);
    const directory = await request(app).get("/api/v1/platform/billing/subscriptions?state=active&planCode=directory-premium&search=Billing").set(auth);
    expect(directory.status).toBe(200);
    expect(directory.body.data.items).toHaveLength(1);
    expect(directory.body.data.items[0]).toMatchObject({ _id: assigned.body.data._id, planSnapshot: { pricePaise: 12345 }, shop: { _id: shop.id, slug: shop.slug } });
    const detail = await request(app).get(`/api/v1/platform/billing/subscriptions/by-id/${assigned.body.data._id}`).set(auth);
    expect(detail.status).toBe(200);
    expect(detail.body.data.subscription.planSnapshot.pricePaise).toBe(12345);
    const planDetail = await request(app).get(`/api/v1/platform/billing/plans/${published.body.data._id}`).set(auth);
    expect(planDetail.status).toBe(200);
    expect(planDetail.body.data.subscriptionCount).toBe(1);
    const filteredPlans = await request(app).get("/api/v1/platform/billing/plans?status=published&search=Directory").set(auth);
    expect(filteredPlans.status).toBe(200);
    expect(filteredPlans.body.data.items.map((item: { _id: string }) => item._id)).toContain(published.body.data._id);
  });
  it("exposes separated global billing metrics and immutable statement reconciliation reads only to Super Admin", async () => {
    const token = await platformToken();
    const { shop, owner } = await shopFixture();
    const auth = { authorization: `Bearer ${token}` };
    const ownerToken = (await createAuthSession({ domain: "shop_member", subjectId: owner.id, shopId: shop.id, role: "shop_owner" })).accessToken;
    await request(app).post("/api/v1/platform/billing/adjustments").set(auth).send({ shopId: shop.id, direction: "debit", amountPaise: 875, referenceKey: `m4:${sequence}:assessment`, description: "Milestone 4 assessed charge" });
    const statement = await request(app).post("/api/v1/platform/billing/invoices").set(auth).send({ shopId: shop.id, periodStart: new Date(Date.now() - 120_000).toISOString(), periodEnd: new Date(Date.now() + 120_000).toISOString() });
    expect(statement.status).toBe(201);
    const receipt = await request(app).post("/api/v1/platform/billing/payments/confirm").set(auth).send({ invoiceId: statement.body.data._id, method: "manual_bank", reference: `M4-BANK-${sequence}`, amountPaise: 875, evidenceNote: "Settlement independently verified" });
    expect(receipt.status).toBe(201);
    expect((await request(app).get("/api/v1/platform/billing/overview")).status).toBe(401);
    expect((await request(app).get("/api/v1/platform/billing/overview").set("authorization", `Bearer ${ownerToken}`)).status).toBe(403);
    const overview = await request(app).get("/api/v1/platform/billing/overview").set(auth);
    expect(overview.status).toBe(200);
    expect(overview.body.data).toMatchObject({ recognizedPlatformRevenuePaise: null });
    expect(overview.body.data.verifiedPayments.amountPaise).toBeGreaterThanOrEqual(875);
    expect(overview.body.data.adjustments.debitsPaise).toBeGreaterThanOrEqual(875);
    const [accounts, ledgerDirectory, statements, detail, payments] = await Promise.all([
      request(app).get(`/api/v1/platform/billing/accounts?search=${encodeURIComponent(shop.name)}`).set(auth),
      request(app).get(`/api/v1/platform/billing/ledger?shopId=${shop.id}&reference=m4`).set(auth),
      request(app).get(`/api/v1/platform/billing/invoices?shopId=${shop.id}&status=paid`).set(auth),
      request(app).get(`/api/v1/platform/billing/invoices/by-id/${statement.body.data._id}`).set(auth),
      request(app).get(`/api/v1/platform/billing/payments?shopId=${shop.id}&method=manual_bank`).set(auth),
    ]);
    expect(accounts.status).toBe(200); expect(accounts.body.data.items[0].shop._id).toBe(shop.id);
    expect(ledgerDirectory.status).toBe(200); expect(ledgerDirectory.body.data.items).toHaveLength(2); expect(ledgerDirectory.body.data.items.map((entry: { entryType: string }) => entry.entryType).sort()).toEqual(["adjustment", "payment_received"]);
    expect(statements.status).toBe(200); expect(statements.body.data.items[0].outstandingPaise).toBe(0);
    expect(detail.status).toBe(200); expect(detail.body.data).toMatchObject({ invoice: { _id: statement.body.data._id, status: "paid" }, shop: { _id: shop.id } });
    expect(detail.body.data.payments).toHaveLength(1); expect(payments.body.data.items).toHaveLength(1);
    expect((await request(app).patch(`/api/v1/platform/billing/ledger/${shop.id}`).set(auth).send({ amountPaise: 1 })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/platform/billing/invoices/by-id/${statement.body.data._id}`).set(auth)).status).toBe(404);
  });
});
