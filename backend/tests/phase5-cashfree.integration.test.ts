import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult } from '../src/integrations/payments/payment-provider.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { cartService } from '../src/modules/carts/cart.service.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { InventoryItemModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { PaymentAttemptModel, PaymentTransactionModel, PaymentVerificationEventModel, ProviderWebhookEventModel, ReconciliationExceptionModel, ShopPaymentSettingsModel } from '../src/modules/payments/payment.model.js';
import { createPaymentService, processPaymentReconciliationBatch } from '../src/modules/payments/payment.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

class MockGateway implements GatewayProvider {
  creates: ProviderOrderInput[] = [];
  payments = new Map<string, ProviderPaymentResult[]>();
  async createOrder(input: ProviderOrderInput): Promise<ProviderOrderResult> {
    this.creates.push(input);
    return { providerOrderId: input.providerOrderId, paymentSessionId: `session-${input.providerOrderId}`, amountPaise: input.amountPaise, currency: input.currency, status: 'ACTIVE' };
  }
  async getPayments(providerOrderId: string): Promise<ProviderPaymentResult[]> { return this.payments.get(providerOrderId) ?? []; }
}

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const customerActor = (shopId: string, subject: string) => ({ subject, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin> | ReturnType<typeof customerActor>, requestId = 'phase5-cashfree') => ({ requestId, actor, shopId: actor.shopId });

let sequence = 0;
async function payable(method: 'cashfree_upi' | 'direct_upi' | 'razorpay' = 'cashfree_upi', stock = 2) {
  sequence += 1;
  const slug = `pay-cf-${sequence}`;
  const shop = await ShopModel.create({ name: `Payment ${sequence}`, slug, status: 'active' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `buyer${sequence}@example.com`, passwordHash: 'unused-test-hash', displayName: `Buyer ${sequence}` });
  const shopActor = admin(shop.id);
  const product = await catalogService.create(shop.id, { name: `Product ${sequence}`, slug: `product-${sequence}`, categoryIds: [], productType: 'simple', basePricePaise: 1_250, sku: `CF-${sequence}`, options: [], tags: [] }, shopActor, audit(shopActor));
  await InventoryItemModel.updateOne({ shopId: shop._id, productId: product._id }, { $set: { stockOnHand: stock } });
  await catalogService.transition(shop.id, product.id, 'published', shopActor, audit(shopActor));
  await cartService.add(shop.id, customer.id, { productId: product.id, quantity: 1 });
  const buyer = customerActor(shop.id, customer.id);
  const order = await orderService.place(shop.id, customer.id, `order-key-${sequence}`, {
    deliveryAddress: { recipientName: customer.displayName, phone: '9876543210', line1: '1 Main Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' }, paymentMethod: method,
  }, buyer, audit(buyer));
  return { shop, customer, buyer, product, order };
}

function webhook(providerOrderId: string, paymentId: string, status = 'SUCCESS', amount = 12.5, currency = 'INR', type = status === 'SUCCESS' ? 'PAYMENT_SUCCESS_WEBHOOK' : 'PAYMENT_FAILED_WEBHOOK') {
  return { type, event_time: new Date().toISOString(), data: { order: { order_id: providerOrderId, order_amount: 12.5, order_currency: 'INR' }, payment: { cf_payment_id: paymentId, payment_status: status, payment_amount: amount, payment_currency: currency } } };
}
function signed(payload: object) {
  const raw = Buffer.from(JSON.stringify(payload));
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', 'test-cashfree-secret').update(timestamp).update(raw).digest('base64');
  return { raw, timestamp, signature };
}

describe('Phase 5 Cashfree payments', () => {
  it('creates the provider session from the immutable server amount', async () => {
    const mock = new MockGateway();
    const service = createPaymentService({ cashfree: mock, razorpay: mock });
    const { shop, customer, buyer, order } = await payable();
    await ShopPaymentSettingsModel.create({ shopId: shop._id, cashfreeUpiEnabled: true });
    const result = await service.initiate(shop.id, customer.id, order.id, 'cashfree_upi', 'cashfree-init-key', buyer, audit(buyer));
    expect(mock.creates).toHaveLength(1);
    expect(mock.creates[0]?.amountPaise).toBe(order.totalPaise);
    expect(mock.creates[0]?.currency).toBe('INR');
    expect(mock.creates[0]?.customer.id).toBe(customer.id);
    expect(result.paymentSessionId).toMatch(/^session-estore_/);
    await expect(service.status(shop.id, new Types.ObjectId().toString(), String(result.attempt._id))).rejects.toMatchObject({ code: 'PAYMENT_ATTEMPT_NOT_FOUND' });
  });

  it('verifies signatures, finalizes once, and ignores duplicate and out-of-order events', async () => {
    const mock = new MockGateway();
    const service = createPaymentService({ cashfree: mock, razorpay: mock });
    const { shop, customer, buyer, product, order } = await payable();
    await ShopPaymentSettingsModel.create({ shopId: shop._id, cashfreeUpiEnabled: true });
    const initiated = await service.initiate(shop.id, customer.id, order.id, 'cashfree_upi', 'cashfree-webhook-key', buyer, audit(buyer));
    const attempt = initiated.attempt;
    const success = signed(webhook(attempt.providerOrderId!, 'cf-payment-success'));
    await expect(service.cashfreeWebhook(success.raw, success.timestamp, 'invalid')).rejects.toMatchObject({ code: 'INVALID_WEBHOOK_SIGNATURE' });
    await expect(service.cashfreeWebhook(success.raw, success.timestamp, success.signature)).resolves.toMatchObject({ result: 'succeeded' });
    await expect(service.cashfreeWebhook(success.raw, success.timestamp, success.signature)).resolves.toEqual({ duplicate: true });
    const failed = signed(webhook(attempt.providerOrderId!, 'cf-payment-success', 'FAILED', 12.5, 'INR', 'PAYMENT_FAILED_WEBHOOK'));
    await service.cashfreeWebhook(failed.raw, failed.timestamp, failed.signature);
    expect((await PaymentAttemptModel.findById(attempt._id))?.status).toBe('succeeded');
    expect((await OrderModel.findById(order._id))?.paymentStatus).toBe('paid');
    const item = await InventoryItemModel.findOne({ productId: product._id });
    expect(item?.stockOnHand).toBe(1);
    expect(item?.reservedStock).toBe(0);
    expect(await PaymentTransactionModel.countDocuments({ attemptId: attempt._id, type: 'payment_success' })).toBe(1);
    expect(await ProviderWebhookEventModel.countDocuments({ provider: 'cashfree' })).toBe(2);
    expect(await PaymentVerificationEventModel.countDocuments({ attemptId: attempt._id })).toBeGreaterThanOrEqual(1);
  });

  it('quarantines amount and currency mismatches without marking the order paid', async () => {
    const mock = new MockGateway();
    const service = createPaymentService({ cashfree: mock, razorpay: mock });
    const { shop, customer, buyer, order } = await payable();
    await ShopPaymentSettingsModel.create({ shopId: shop._id, cashfreeUpiEnabled: true });
    const { attempt } = await service.initiate(shop.id, customer.id, order.id, 'cashfree_upi', 'cashfree-mismatch-key', buyer, audit(buyer));
    const mismatchPayload = webhook(attempt.providerOrderId!, 'cf-mismatch');
    mismatchPayload.data.order.order_amount = 99.99;
    const mismatch = signed(mismatchPayload);
    await expect(service.cashfreeWebhook(mismatch.raw, mismatch.timestamp, mismatch.signature)).resolves.toEqual({ quarantined: true });
    expect((await PaymentAttemptModel.findById(attempt._id))?.status).toBe('manual_resolution');
    expect((await OrderModel.findById(order._id))?.paymentStatus).toBe('unpaid');
    expect(await ReconciliationExceptionModel.countDocuments({ attemptId: attempt._id })).toBe(1);
    const exception = await ReconciliationExceptionModel.findOne({ attemptId: attempt._id });
    const resolver = admin(shop.id);
    await service.resolveException(shop.id, exception!.id, 'Provider evidence reviewed; no financial mutation performed', resolver, audit(resolver));
    expect((await ReconciliationExceptionModel.findById(exception!._id))?.status).toBe('resolved');
    expect(await PaymentTransactionModel.countDocuments({ attemptId: attempt._id })).toBe(0);
    expect(await AuditEventModel.countDocuments({ action: 'payment.exception_resolved', targetId: exception!.id })).toBe(1);
  });

  it('maps webhooks by server provider reference and never trusts payload tenant hints', async () => {
    const mock = new MockGateway();
    const service = createPaymentService({ cashfree: mock, razorpay: mock });
    const first = await payable();
    const second = await payable();
    await ShopPaymentSettingsModel.create([{ shopId: first.shop._id, cashfreeUpiEnabled: true }, { shopId: second.shop._id, cashfreeUpiEnabled: true }]);
    const a = await service.initiate(first.shop.id, first.customer.id, first.order.id, 'cashfree_upi', 'tenant-a-key', first.buyer, audit(first.buyer));
    const b = await service.initiate(second.shop.id, second.customer.id, second.order.id, 'cashfree_upi', 'tenant-b-key', second.buyer, audit(second.buyer));
    const payload = webhook(a.attempt.providerOrderId!, 'cf-cross-tenant') as Record<string, unknown>;
    payload.shop_id = second.shop.id;
    const event = signed(payload);
    await service.cashfreeWebhook(event.raw, event.timestamp, event.signature);
    expect((await PaymentAttemptModel.findById(a.attempt._id))?.status).toBe('succeeded');
    expect((await PaymentAttemptModel.findById(b.attempt._id))?.status).toBe('pending');
  });

  it('reconciles authoritative provider status and supports retry batches', async () => {
    const mock = new MockGateway();
    const service = createPaymentService({ cashfree: mock, razorpay: mock });
    const { shop, customer, buyer, order } = await payable();
    await ShopPaymentSettingsModel.create({ shopId: shop._id, cashfreeUpiEnabled: true });
    const { attempt } = await service.initiate(shop.id, customer.id, order.id, 'cashfree_upi', 'cashfree-reconcile-key', buyer, audit(buyer));
    mock.payments.set(attempt.providerOrderId!, [{ providerOrderId: attempt.providerOrderId!, providerPaymentId: 'cf-reconciled', amountPaise: order.totalPaise, currency: 'INR', status: 'SUCCESS', occurredAt: new Date() }]);
    expect(await processPaymentReconciliationBatch(service)).toBe(1);
    expect((await PaymentAttemptModel.findById(attempt._id))?.status).toBe('succeeded');
    expect(await PaymentTransactionModel.countDocuments({ attemptId: attempt._id })).toBe(1);
  });
});
