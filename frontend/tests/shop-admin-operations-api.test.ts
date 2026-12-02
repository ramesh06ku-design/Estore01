import { describe, expect, it, vi } from "vitest";
import { inventoryApi } from "@/features/shop-admin/inventory/api";
import { ordersApi } from "@/features/shop-admin/orders/api";
import { customersApi } from "@/features/shop-admin/customers/api";
import { paymentsApi } from "@/features/shop-admin/payments/api";
import { shipmentsApi } from "@/features/shop-admin/shipments/api";
import { returnsApi } from "@/features/shop-admin/returns/api";
import { settingsApi } from "@/features/shop-admin/settings/api";
import { teamApi } from "@/features/shop-admin/team/api";
import { subscriptionApi } from "@/features/shop-admin/subscription/api";
import { shopBillingApi } from "@/features/shop-admin/billing/api";
import { supportApi } from "@/features/shop-admin/support/api";
describe("shop admin operational API contracts", () => {
  it("uses bounded tenant inventory reads and transactional adjustments", async () => {
    const request = vi.fn().mockResolvedValue({ items: [], nextCursor: null });
    await inventoryApi.list(
      request,
      { limit: 20, search: "Tea", stock: "low_stock" },
      "cursor",
    );
    await inventoryApi.adjust(request, "item/id", {
      delta: -2,
      reason: "damage",
      note: "Damaged during count",
    });
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/catalog/inventory?limit=20&search=Tea&stock=low_stock&cursor=cursor",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/catalog/inventory/item%2Fid/adjust",
      {
        method: "POST",
        body: { delta: -2, reason: "damage", note: "Damaged during count" },
      },
    );
    expect(JSON.stringify(request.mock.calls)).not.toContain("shopId");
  });
  it("uses supported order directory, detail and audited transition routes", async () => {
    const request = vi.fn().mockResolvedValue({});
    await ordersApi.list(request, {
      limit: 20,
      search: "EST-",
      status: "confirmed",
    });
    await ordersApi.detail(request, "order/id");
    await ordersApi.transition(
      request,
      "order/id",
      "processing",
      "Packing started",
    );
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/orders?limit=20&search=EST-&status=confirmed",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/orders/order%2Fid",
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "shop_member",
      "/tenant/admin/orders/order%2Fid/status",
      {
        method: "PATCH",
        body: { status: "processing", note: "Packing started" },
      },
    );
  });
  it("uses safe customer directory, history and status contracts", async () => {
    const request = vi.fn().mockResolvedValue({});
    await customersApi.list(request, {
      limit: 20,
      search: "Buyer",
      status: "active",
      sort: "name_asc",
    });
    await customersApi.orders(request, "customer/id");
    await customersApi.status(
      request,
      "customer/id",
      "disabled",
      "Fraud review",
    );
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/customers?limit=20&search=Buyer&status=active&sort=name_asc",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/customers/customer%2Fid/orders?limit=20",
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "shop_member",
      "/tenant/admin/customers/customer%2Fid/status",
      { method: "PATCH", body: { status: "disabled", reason: "Fraud review" } },
    );
  });
  it("keeps Direct UPI evidence separate from verified approval", async () => {
    const request = vi.fn().mockResolvedValue({});
    await paymentsApi.evidence(request, "attempt/id");
    await paymentsApi.approve(request, "attempt/id", {
      bankReceiptChecked: true,
      verifiedAmountPaise: 12345,
      verifiedRecipient: "merchant@upi",
      notes: "Matched bank receipt",
    });
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/payments/attempts/attempt%2Fid/evidence",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/payments/attempts/attempt%2Fid/approve",
      {
        method: "POST",
        body: {
          bankReceiptChecked: true,
          verifiedAmountPaise: 12345,
          verifiedRecipient: "merchant@upi",
          notes: "Matched bank receipt",
        },
      },
    );
  });
  it("uses tenant shipment list, detail and server-validated transitions", async () => {
    const request = vi.fn().mockResolvedValue({});
    await shipmentsApi.list(request, { limit: 20, status: "packed" }, "cursor");
    await shipmentsApi.transition(
      request,
      "shipment/id",
      "dispatched",
      "Handed to courier",
    );
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/shipments?limit=20&status=packed&cursor=cursor",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/shipments/shipment%2Fid/status",
      {
        method: "PATCH",
        body: { status: "dispatched", publicMessage: "Handed to courier" },
      },
    );
  });
  it("uses idempotent refund and audited return decision contracts", async () => {
    const request = vi.fn().mockResolvedValue({});
    await returnsApi.decide(request, "return/id", "approved", "Within policy");
    await returnsApi.gatewayRefund(
      request,
      "return/id",
      1000,
      "refund-key-123",
    );
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/returns/return%2Fid/decision",
      {
        method: "POST",
        body: { decision: "approved", reason: "Within policy" },
      },
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/returns/return%2Fid/refunds/gateway",
      {
        method: "POST",
        body: { amountPaise: 1000, idempotencyKey: "refund-key-123" },
      },
    );
  });

  it("uses tenant-resolved settings contracts without a browser-supplied shop identifier", async () => {
    const request = vi.fn().mockResolvedValue({});
    await settingsApi.shop(request);
    await settingsApi.updateShop(request, { name: "Demo Store" });
    await settingsApi.payment(request);
    await settingsApi.shipping(request);
    await settingsApi.returns(request);
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/settings",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/settings",
      { method: "PATCH", body: { name: "Demo Store" } },
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "shop_member",
      "/tenant/admin/payments/settings",
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      "shop_member",
      "/tenant/admin/shipping/settings",
    );
    expect(request).toHaveBeenNthCalledWith(
      5,
      "shop_member",
      "/tenant/admin/returns/settings",
    );
    expect(JSON.stringify(request.mock.calls)).not.toContain("shopId");
  });

  it("uses the owner-controlled team invitation, role and deactivation contracts", async () => {
    const request = vi.fn().mockResolvedValue({});
    await teamApi.list(request, "active", "cursor");
    await teamApi.invite(request, "member@example.test", "shop_admin");
    await teamApi.role(request, "member/id", "shop_owner");
    await teamApi.deactivate(request, "member/id");
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/members?limit=20&status=active&cursor=cursor",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/members/invitations",
      {
        method: "POST",
        body: { email: "member@example.test", role: "shop_admin" },
      },
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "shop_member",
      "/tenant/members/member%2Fid/role",
      { method: "PATCH", body: { role: "shop_owner" } },
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      "shop_member",
      "/tenant/members/member%2Fid",
      { method: "DELETE" },
    );
  });

  it("keeps subscription and platform billing read-only and separate from customer payments", async () => {
    const request = vi.fn().mockResolvedValue({});
    await subscriptionApi.overview(request);
    await subscriptionApi.entitlements(request);
    await subscriptionApi.quota(request);
    await shopBillingApi.ledger(request, "ledger-cursor");
    await shopBillingApi.invoices(request);
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/billing/overview",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/catalog/entitlements",
    );
    expect(request.mock.calls[2]?.[1]).toMatch(
      /^\/tenant\/admin\/dashboard\/inventory\?from=\d{4}-01-01&to=\d{4}-12-31&limit=1$/,
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      "shop_member",
      "/tenant/admin/billing/ledger?limit=20&cursor=ledger-cursor",
    );
    expect(request).toHaveBeenNthCalledWith(
      5,
      "shop_member",
      "/tenant/admin/billing/invoices?limit=20",
    );
    expect(request.mock.calls.every((call) => call.length === 2)).toBe(true);
  });

  it("uses tenant support directory, ticket creation, detail and conversation contracts", async () => {
    const request = vi.fn().mockResolvedValue({});
    await supportApi.list(request, { limit: 20, status: "open" }, "cursor");
    await supportApi.create(request, {
      subject: "Need help",
      category: "technical",
      priority: "normal",
      message: "Please investigate",
    });
    await supportApi.detail(request, "ticket/id");
    await supportApi.reply(request, "ticket/id", "More context");
    expect(request).toHaveBeenNthCalledWith(
      1,
      "shop_member",
      "/tenant/admin/support?limit=20&status=open&cursor=cursor",
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "shop_member",
      "/tenant/admin/support",
      {
        method: "POST",
        body: {
          subject: "Need help",
          category: "technical",
          priority: "normal",
          message: "Please investigate",
        },
      },
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      "shop_member",
      "/tenant/admin/support/ticket%2Fid",
    );
    expect(request).toHaveBeenNthCalledWith(
      4,
      "shop_member",
      "/tenant/admin/support/ticket%2Fid/messages",
      { method: "POST", body: { message: "More context" } },
    );
  });
});
