import request from 'supertest';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { dashboardService } from '../src/modules/dashboard/dashboard.service.js';
import { InventoryItemModel, InventoryMovementModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel, ReconciliationExceptionModel } from '../src/modules/payments/payment.model.js';
import { ShopUsageModel } from '../src/modules/plans/plan.model.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { RefundReconciliationExceptionModel, RefundRequestModel, RefundTransactionModel } from '../src/modules/refunds/refund.model.js';
import { ReturnRequestModel } from '../src/modules/returns/return.model.js';
import { ShipmentModel } from '../src/modules/shipments/shipment.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

let sequence = 0;
const address = { recipientName: 'Dashboard Buyer', phone: '9876543210', line1: '1 Metrics Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' };

async function ownerToken(shopId: Types.ObjectId, slug: string): Promise<string> {
  await ShopMemberModel.create({ shopId, emailNormalized: `owner@${slug}.test`, passwordHash: await hashPassword('StrongPassword123!'), displayName: 'Owner', role: 'shop_owner' });
  const response = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', `${slug}.localhost`).send({ email: `owner@${slug}.test`, password: 'StrongPassword123!' });
  return String(response.body.data.accessToken);
}

async function fixture() {
  sequence += 1;
  const shop = await ShopModel.create({ name: `Dashboard ${sequence}`, slug: `dashboard-${sequence}`, status: 'active', planCode: 'free' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `dashboard-${sequence}@example.com`, passwordHash: 'unused', displayName: 'Dashboard Buyer' });
  return { shop, customer };
}

async function orderFor(shopId: Types.ObjectId, customerId: Types.ObjectId, input: { total: number; status?: string; paymentStatus?: string; fulfillmentStatus?: string; paymentMethod?: 'cashfree_upi' | 'direct_upi' | 'razorpay'; createdAt?: Date; productId?: Types.ObjectId; inventoryItemId?: Types.ObjectId }) {
  const productId = input.productId ?? new Types.ObjectId(); const inventoryItemId = input.inventoryItemId ?? new Types.ObjectId();
  return OrderModel.create({
    shopId, customerId, orderNumber: `DASH-${new Types.ObjectId()}`, status: input.status ?? 'confirmed', paymentStatus: input.paymentStatus ?? 'paid', fulfillmentStatus: input.fulfillmentStatus ?? 'unfulfilled', paymentMethod: input.paymentMethod ?? 'cashfree_upi', deliveryAddress: address,
    lines: [{ productId, inventoryItemId, name: 'Snapshot product', sku: 'SNAPSHOT', quantity: 1, unitPricePaise: input.total, lineTotalPaise: input.total }], subtotalPaise: input.total, shippingPaise: 0, discountPaise: 0, taxPaise: 0, totalPaise: input.total, reservationExpiresAt: new Date(Date.now() + 60_000), ...(input.createdAt ? { createdAt: input.createdAt, updatedAt: input.createdAt } : {}),
  });
}

async function verifiedPayment(shopId: Types.ObjectId, customerId: Types.ObjectId, orderId: Types.ObjectId, amount: number, occurredAt: Date, method: 'cashfree_upi' | 'direct_upi' | 'razorpay' = 'cashfree_upi') {
  const provider = method === 'cashfree_upi' ? 'cashfree' : method;
  const attempt = await PaymentAttemptModel.create({ shopId, customerId, orderId, method, provider, status: 'succeeded', amountPaise: amount, currency: 'INR', idempotencyKey: `dash-payment-${new Types.ObjectId()}`, providerOrderId: `dash-order-${new Types.ObjectId()}`, providerPaymentId: `dash-payment-${new Types.ObjectId()}` });
  const transaction = await PaymentTransactionModel.create({ shopId, orderId, attemptId: attempt._id, provider, providerTransactionId: `dash-transaction-${new Types.ObjectId()}`, type: method === 'direct_upi' ? 'manual_approval' : 'payment_success', amountPaise: amount, currency: 'INR', evidenceHash: `hash-${new Types.ObjectId()}`, occurredAt });
  return { attempt, transaction };
}

describe('Phase 7 shop admin dashboard', () => {
  it('calculates tenant-scoped overview metrics from orders and immutable verified financial records', async () => {
    const first = await fixture(); const second = await fixture();
    await CustomerModel.create({ shopId: first.shop._id, emailNormalized: `second-${sequence}@example.com`, passwordHash: 'unused', displayName: 'Second Buyer' });
    const paid = await orderFor(first.shop._id, first.customer._id, { total: 1000 });
    await orderFor(first.shop._id, first.customer._id, { total: 500, status: 'pending_payment', paymentStatus: 'unpaid' });
    await orderFor(first.shop._id, first.customer._id, { total: 900, status: 'cancelled', paymentStatus: 'unpaid', fulfillmentStatus: 'cancelled' });
    const { attempt } = await verifiedPayment(first.shop._id, first.customer._id, paid._id, 1000, new Date());
    await PaymentTransactionModel.create({ shopId: first.shop._id, orderId: paid._id, attemptId: attempt._id, provider: 'cashfree', providerTransactionId: `duplicate-evidence-${sequence}`, type: 'payment_success', amountPaise: 1000, currency: 'INR', evidenceHash: 'duplicate-provider-evidence', occurredAt: new Date() });
    const returnId = new Types.ObjectId(); const refundId = new Types.ObjectId();
    await RefundTransactionModel.create({ shopId: first.shop._id, orderId: paid._id, refundRequestId: refundId, provider: 'cashfree', providerTransactionId: `refund-${sequence}`, type: 'provider_succeeded', amountPaise: 200, currency: 'INR', evidenceHash: 'refund-evidence', occurredAt: new Date() });
    await ProductModel.create([{ shopId: first.shop._id, name: 'Published', slug: `published-${sequence}`, status: 'published', basePricePaise: 1000 }, { shopId: first.shop._id, name: 'Draft', slug: `draft-${sequence}`, status: 'draft', basePricePaise: 1000 }]);
    const productId = new Types.ObjectId();
    await InventoryItemModel.create([{ shopId: first.shop._id, productId, stockOnHand: 2, reservedStock: 1, lowStockThreshold: 2 }, { shopId: first.shop._id, productId: new Types.ObjectId(), stockOnHand: 0, reservedStock: 0, lowStockThreshold: 1 }]);
    await PaymentAttemptModel.create({ shopId: first.shop._id, customerId: first.customer._id, orderId: paid._id, method: 'direct_upi', provider: 'direct_upi', status: 'requires_review', amountPaise: 1000, currency: 'INR', idempotencyKey: `review-${sequence}` });
    await ReconciliationExceptionModel.create({ shopId: first.shop._id, orderId: paid._id, attemptId: attempt._id, type: 'provider_error', status: 'open', details: { reason: 'test' } });
    await RefundReconciliationExceptionModel.create({ shopId: first.shop._id, orderId: paid._id, refundRequestId: refundId, type: 'provider_error', status: 'open', details: { reason: 'test' } });
    await ShipmentModel.create({ shopId: first.shop._id, orderId: paid._id, customerId: first.customer._id, direction: 'forward', fulfillmentType: 'manual_delivery', carrierIdentifier: 'manual', status: 'created', courierName: 'Courier', deliveryAddress: address, items: [{ orderLineId: paid.lines[0]!._id, productId, name: 'Snapshot product', quantity: 1 }] });
    await ReturnRequestModel.create({ _id: returnId, shopId: first.shop._id, orderId: paid._id, customerId: first.customer._id, status: 'requested', reason: 'Test return', requestHash: `request-${sequence}`.padEnd(64, '0').slice(0, 64), policyRevision: 1, returnDeadlineAt: new Date(Date.now() + 86_400_000) });
    await orderFor(second.shop._id, second.customer._id, { total: 9999 });

    const result = await dashboardService.overview(first.shop.id);
    expect(result.orders.totalOrders).toBe(3); expect(result.orders.grossOrderValuePaise).toBe(1500);
    expect(result.financials).toEqual({ verifiedCollectedPaise: 1000, successfulRefundsPaise: 200, netCollectedPaise: 800 });
    expect(result.customers.total).toBe(2); expect(result.products).toEqual({ active: 1, draft: 1 });
    expect(result.inventory).toEqual({ lowStock: 1, outOfStock: 1 });
    expect(result.operations).toEqual({ pendingDirectUpiVerification: 1, openPaymentExceptions: 1, openRefundExceptions: 1, pendingShipments: 1, pendingReturns: 1 });
  });

  it('uses Asia/Kolkata day boundaries, deduplicates verified revenue, and reports trends and methods', async () => {
    const { shop, customer } = await fixture();
    const beforeBoundary = await orderFor(shop._id, customer._id, { total: 700, createdAt: new Date('2026-01-01T18:29:59.000Z') });
    const atBoundary = await orderFor(shop._id, customer._id, { total: 900, createdAt: new Date('2026-01-01T18:30:00.000Z'), paymentMethod: 'direct_upi' });
    await verifiedPayment(shop._id, customer._id, beforeBoundary._id, 700, new Date('2026-01-01T18:29:59.000Z'));
    const second = await verifiedPayment(shop._id, customer._id, atBoundary._id, 900, new Date('2026-01-01T18:30:00.000Z'), 'direct_upi');
    await PaymentTransactionModel.create({ shopId: shop._id, orderId: atBoundary._id, attemptId: second.attempt._id, provider: 'direct_upi', providerTransactionId: `duplicate-boundary-${sequence}`, type: 'manual_approval', amountPaise: 900, currency: 'INR', evidenceHash: 'duplicate', occurredAt: new Date('2026-01-01T18:31:00.000Z') });
    const result = await dashboardService.sales(shop.id, { from: '2026-01-02', to: '2026-01-02', granularity: 'daily' });
    expect(result.summary.verifiedCollectedPaise).toBe(900); expect(result.summary.totalOrders).toBe(1); expect(result.summary.averageOrderValuePaise).toBe(900);
    expect(result.paymentSeries).toHaveLength(1); expect(result.paymentSeries[0]?.amountPaise).toBe(900);
    expect(result.paymentMethodBreakdown).toEqual([{ method: 'direct_upi', amountPaise: 900, orderCount: 1 }]);
    expect(result.topSellingProducts[0]?.quantity).toBe(1);
  });

  it('reports available, reserved, damaged and non-resellable inventory with movement and quota summaries', async () => {
    const { shop } = await fixture(); const product = await ProductModel.create({ shopId: shop._id, name: 'Stock product', slug: `stock-${sequence}`, status: 'published', basePricePaise: 1000 });
    const item = await InventoryItemModel.create({ shopId: shop._id, productId: product._id, stockOnHand: 10, reservedStock: 3, damagedStock: 2, nonResellableStock: 1, lowStockThreshold: 7 });
    await InventoryMovementModel.create({ shopId: shop._id, inventoryItemId: item._id, productId: product._id, delta: 5, reason: 'restock', bucket: 'available', quantity: 5, actorId: new Types.ObjectId(), balanceAfter: 10 });
    await ShopUsageModel.create({ shopId: shop._id, publishedProducts: 1 });
    const result = await dashboardService.inventory(shop.id, { limit: 20 });
    expect(result.totals).toMatchObject({ stockOnHand: 10, reservedStock: 3, availableStock: 7, damagedStock: 2, nonResellableStock: 1 });
    expect(result.lowStock).toHaveLength(1); expect(result.lowStock[0]?.productName).toBe('Stock product');
    expect(result.movementSummary).toEqual([{ reason: 'restock', bucket: 'available', movementCount: 1, netDelta: 5, quantity: 5 }]);
    expect(result.publicationQuota).toMatchObject({ used: 1, limit: 100, remaining: 99, overLimit: false });
  });

  it('summarizes order, shipment, return, refund and alert operations without leaking tenants', async () => {
    const first = await fixture(); const second = await fixture();
    const order = await orderFor(first.shop._id, first.customer._id, { total: 1000, fulfillmentStatus: 'processing' });
    await ShipmentModel.create({ shopId: first.shop._id, orderId: order._id, customerId: first.customer._id, direction: 'forward', fulfillmentType: 'manual_delivery', carrierIdentifier: 'manual', status: 'delivery_failed', courierName: 'Courier', deliveryAddress: address, items: [{ orderLineId: order.lines[0]!._id, productId: order.lines[0]!.productId, name: 'Snapshot product', quantity: 1 }] });
    const returnRequest = await ReturnRequestModel.create({ shopId: first.shop._id, orderId: order._id, customerId: first.customer._id, status: 'under_review', reason: 'Review', requestHash: `ops-${sequence}`.padEnd(64, '0').slice(0, 64), policyRevision: 1, returnDeadlineAt: new Date(Date.now() + 86_400_000) });
    const attempt = await PaymentAttemptModel.create({ shopId: first.shop._id, customerId: first.customer._id, orderId: order._id, method: 'cashfree_upi', provider: 'cashfree', status: 'succeeded', amountPaise: 1000, currency: 'INR', idempotencyKey: `ops-payment-${sequence}` });
    await RefundRequestModel.create({ shopId: first.shop._id, orderId: order._id, returnRequestId: returnRequest._id, customerId: first.customer._id, paymentAttemptId: attempt._id, provider: 'cashfree', status: 'manual_review', amountPaise: 500, idempotencyKey: `ops-refund-${sequence}` });
    await InventoryItemModel.create({ shopId: first.shop._id, productId: new Types.ObjectId(), stockOnHand: 0, reservedStock: 0, lowStockThreshold: 1 });
    const [orders, fulfillment, payments, alerts, foreign] = await Promise.all([
      dashboardService.orders(first.shop.id, { limit: 20 }), dashboardService.fulfillment(first.shop.id, { limit: 20 }), dashboardService.payments(first.shop.id, { limit: 20 }), dashboardService.alerts(first.shop.id, { limit: 20 }), dashboardService.overview(second.shop.id),
    ]);
    expect(orders.requiringFulfillment).toHaveLength(1); expect(fulfillment.shipmentExceptions).toHaveLength(1); expect(fulfillment.returnsAwaitingReview).toHaveLength(1);
    expect(payments.refundsAwaitingAction).toHaveLength(1); expect(alerts.alerts.map((item) => item.code)).toEqual(expect.arrayContaining(['out_of_stock', 'shipment_exception', 'return_review', 'refund_action']));
    expect(foreign.orders.totalOrders).toBe(0); expect(foreign.financials.netCollectedPaise).toBe(0);
  });

  it('enforces admin authentication, cross-tenant tokens, invalid dates and pagination bounds over HTTP', async () => {
    const first = await fixture(); const second = await fixture(); const [firstToken, secondToken] = await Promise.all([ownerToken(first.shop._id, first.shop.slug), ownerToken(second.shop._id, second.shop.slug)]);
    const endpoint = '/api/v1/tenant/admin/dashboard/overview';
    expect((await request(app).get(endpoint).set('host', `${first.shop.slug}.localhost`)).status).toBe(401);
    expect((await request(app).get(endpoint).set('host', `${second.shop.slug}.localhost`).set('authorization', `Bearer ${firstToken}`)).status).toBe(403);
    expect((await request(app).get(endpoint).set('host', `${second.shop.slug}.localhost`).set('authorization', `Bearer ${secondToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/tenant/admin/dashboard/sales?from=2026-02-01&to=2026-01-01').set('host', `${first.shop.slug}.localhost`).set('authorization', `Bearer ${firstToken}`)).status).toBe(400);
    expect((await request(app).get('/api/v1/tenant/admin/dashboard/orders?limit=101').set('host', `${first.shop.slug}.localhost`).set('authorization', `Bearer ${firstToken}`)).status).toBe(400);
  });
});
