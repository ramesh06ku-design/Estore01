import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { app } from '../src/app.js';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult } from '../src/integrations/payments/payment-provider.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { cartService } from '../src/modules/carts/cart.service.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel, OrderReservationModel } from '../src/modules/orders/order.model.js';
import { orderService, releaseExpiredReservations } from '../src/modules/orders/order.service.js';
import { PaymentAttemptModel, PaymentTransactionModel, PaymentVerificationEventModel, ReconciliationExceptionModel, ShopPaymentSettingsModel } from '../src/modules/payments/payment.model.js';
import { createPaymentService } from '../src/modules/payments/payment.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

class DisabledGateway implements GatewayProvider {
  async createOrder(_input: ProviderOrderInput): Promise<ProviderOrderResult> { throw new Error('Provider should not be called'); }
  async getPayments(_providerOrderId: string): Promise<ProviderPaymentResult[]> { return []; }
}
const gateway = new DisabledGateway();
const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const customerActor = (shopId: string, subject: string) => ({ subject, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin> | ReturnType<typeof customerActor>, requestId = 'phase5-direct') => ({ requestId, actor, shopId: actor.shopId });

let sequence = 100;
async function payable(method: 'direct_upi' | 'razorpay' = 'direct_upi', stock = 2) {
  sequence += 1;
  const slug = `pay-upi-${sequence}`;
  const shop = await ShopModel.create({ name: `UPI ${sequence}`, slug, status: 'active' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `upi${sequence}@example.com`, passwordHash: 'unused-test-hash', displayName: `UPI Buyer ${sequence}` });
  const shopActor = admin(shop.id);
  const product = await catalogService.create(shop.id, { name: `UPI Product ${sequence}`, slug: `upi-product-${sequence}`, categoryIds: [], productType: 'simple', basePricePaise: 2_345, sku: `UPI-${sequence}`, options: [], tags: [] }, shopActor, audit(shopActor));
  await InventoryItemModel.updateOne({ shopId: shop._id, productId: product._id }, { $set: { stockOnHand: stock } });
  await catalogService.transition(shop.id, product.id, 'published', shopActor, audit(shopActor));
  await cartService.add(shop.id, customer.id, { productId: product.id, quantity: 1 });
  const buyer = customerActor(shop.id, customer.id);
  const order = await orderService.place(shop.id, customer.id, `upi-order-key-${sequence}`, {
    deliveryAddress: { recipientName: customer.displayName, phone: '9876543210', line1: '1 Main Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001', countryCode: 'IN' }, paymentMethod: method,
  }, buyer, audit(buyer));
  return { shop, customer, buyer, product, order, shopActor };
}

async function directAttempt() {
  const context = await payable();
  const service = createPaymentService({ cashfree: gateway, razorpay: gateway });
  await service.updateSettings(context.shop.id, { directUpiEnabled: true, directUpiId: 'merchant@upi', directUpiPayeeName: 'Merchant Name' }, context.shopActor, audit(context.shopActor));
  const initiated = await service.initiate(context.shop.id, context.customer.id, context.order.id, 'direct_upi', `direct-key-${sequence}`, context.buyer, audit(context.buyer));
  return { ...context, service, ...initiated };
}

describe('Phase 5 Direct UPI and payment security', () => {
  it('protects settings, snapshots UPI details, and generates an exact-amount URI and QR', async () => {
    const { shop, customer, buyer, order, shopActor } = await payable();
    const service = createPaymentService({ cashfree: gateway, razorpay: gateway });
    expect((await request(app).get('/api/v1/tenant/admin/payments/settings').set('host', `${shop.slug}.localhost`)).status).toBe(401);
    await service.updateSettings(shop.id, { directUpiEnabled: true, directUpiId: 'first@upi', directUpiPayeeName: 'First Merchant' }, shopActor, audit(shopActor));
    const initiated = await service.initiate(shop.id, customer.id, order.id, 'direct_upi', 'snapshot-direct-key', buyer, audit(buyer));
    expect(initiated.upiUri).toContain('pa=first%40upi');
    expect(initiated.upiUri).toContain('am=23.45');
    expect(initiated.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    await service.updateSettings(shop.id, { directUpiId: 'changed@upi', directUpiPayeeName: 'Changed Merchant' }, shopActor, audit(shopActor));
    const stored = await PaymentAttemptModel.findById(initiated.attempt._id).lean();
    expect(stored?.upiSnapshot?.upiId).toBe('first@upi');
    expect(stored?.upiSnapshot?.payeeName).toBe('First Merchant');
  });

  it('accepts restricted proof evidence without treating it as payment confirmation', async () => {
    const { shop, customer, buyer, attempt, service } = await directAttempt();
    const authorized = await service.authorizeProof(shop.id, customer.id, attempt.id);
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
    const result = await service.submitProof(shop.id, customer.id, attempt.id, { utr: 'UTR123456789', screenshot: { uploadToken: authorized.uploadToken, contentBase64: png, mimeType: 'image/png' } }, buyer, audit(buyer));
    expect(result.status).toBe('requires_review');
    expect((await PaymentAttemptModel.findById(attempt._id))?.status).not.toBe('succeeded');
    expect((await OrderModel.findById(attempt.orderId))?.paymentStatus).toBe('pending_review');
    const evidence = await service.evidence(shop.id, attempt.id);
    expect(evidence.utr).toBe('UTR123456789');
    expect(evidence.proofDeliveryUrl).toMatch(/^development:\/\//);
  });

  it('requires an authorized verifier affirmation and prevents duplicate approval or stock decrement', async () => {
    const { shop, customer, buyer, product, order, shopActor, attempt, service } = await directAttempt();
    await service.submitProof(shop.id, customer.id, attempt.id, { utr: 'APPROVE123456' }, buyer, audit(buyer));
    expect((await request(app).post(`/api/v1/tenant/admin/payments/attempts/${attempt.id}/approve`).set('host', `${shop.slug}.localhost`).send({ bankReceiptChecked: true, verifiedAmountPaise: order.totalPaise, verifiedRecipient: 'merchant@upi', notes: 'checked' })).status).toBe(401);
    const approval = { bankReceiptChecked: true as const, verifiedAmountPaise: order.totalPaise, verifiedRecipient: 'merchant@upi', notes: 'Bank receipt, recipient, and amount checked' };
    await service.approve(shop.id, attempt.id, approval, shopActor, audit(shopActor));
    await service.approve(shop.id, attempt.id, approval, shopActor, audit(shopActor));
    const item = await InventoryItemModel.findOne({ productId: product._id });
    expect(item?.stockOnHand).toBe(1);
    expect(item?.reservedStock).toBe(0);
    expect((await OrderModel.findById(order._id))?.paymentStatus).toBe('paid');
    expect(await PaymentTransactionModel.countDocuments({ attemptId: attempt._id, type: 'manual_approval' })).toBe(1);
    expect(await InventoryMovementModel.countDocuments({ inventoryItemId: item?._id, reason: 'sale' })).toBe(1);
    expect(await PaymentVerificationEventModel.countDocuments({ attemptId: attempt._id, outcome: 'accepted' })).toBe(1);
    expect(await AuditEventModel.countDocuments({ targetId: attempt.id, action: 'payment.verified' })).toBe(1);
  });

  it('preserves verified payment evidence when an expired reservation cannot be fulfilled', async () => {
    const { shop, customer, buyer, order, shopActor, attempt, service } = await directAttempt();
    await service.submitProof(shop.id, customer.id, attempt.id, { utr: 'EXPIRED123456' }, buyer, audit(buyer));
    await OrderReservationModel.updateMany({ orderId: order._id }, { $set: { expiresAt: new Date(0) } });
    await releaseExpiredReservations();
    await service.approve(shop.id, attempt.id, { bankReceiptChecked: true, verifiedAmountPaise: order.totalPaise, verifiedRecipient: 'merchant@upi', notes: 'Receipt verified after reservation expiry' }, shopActor, audit(shopActor));
    expect((await PaymentAttemptModel.findById(attempt._id))?.status).toBe('succeeded');
    expect((await OrderModel.findById(order._id))?.paymentStatus).toBe('paid');
    expect((await OrderModel.findById(order._id))?.status).toBe('expired');
    expect(await ReconciliationExceptionModel.countDocuments({ attemptId: attempt._id, type: 'paid_but_unfulfillable' })).toBe(1);
  });

  it('serializes payment approval and expiry races without double financial or inventory writes', async () => {
    const { shop, customer, buyer, product, order, shopActor, attempt, service } = await directAttempt();
    await service.submitProof(shop.id, customer.id, attempt.id, { utr: 'RACE12345678' }, buyer, audit(buyer));
    await OrderReservationModel.updateMany({ orderId: order._id }, { $set: { expiresAt: new Date(0) } });
    const approval = service.approve(shop.id, attempt.id, { bankReceiptChecked: true, verifiedAmountPaise: order.totalPaise, verifiedRecipient: 'merchant@upi', notes: 'Verified during expiry race' }, shopActor, audit(shopActor));
    await Promise.allSettled([approval, releaseExpiredReservations()]);
    const item = await InventoryItemModel.findOne({ productId: product._id });
    const storedOrder = await OrderModel.findById(order._id);
    expect(item?.reservedStock).toBe(0);
    expect([1, 2]).toContain(item?.stockOnHand);
    expect(storedOrder?.paymentStatus).toBe('paid');
    expect(await PaymentTransactionModel.countDocuments({ attemptId: attempt._id, type: 'manual_approval' })).toBe(1);
    expect(await ReconciliationExceptionModel.countDocuments({ attemptId: attempt._id, type: 'paid_but_unfulfillable' })).toBe(storedOrder?.status === 'expired' ? 1 : 0);
  });

  it('allows only one successful Direct UPI payment for a concurrently approved UTR', async () => {
    await PaymentAttemptModel.createIndexes();
    const { shop, customer, buyer, product, order, shopActor, attempt, service } = await directAttempt();
    await cartService.add(shop.id, customer.id, { productId: product.id, quantity: 1 });
    const secondOrder = await orderService.place(shop.id, customer.id, `second-upi-order-${sequence}`, {
      deliveryAddress: { recipientName: customer.displayName, phone: '9876543210', line1: '1 Main Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001', countryCode: 'IN' }, paymentMethod: 'direct_upi',
    }, buyer, audit(buyer));
    const second = await service.initiate(shop.id, customer.id, secondOrder.id, 'direct_upi', `second-direct-key-${sequence}`, buyer, audit(buyer));
    await Promise.all([
      service.submitProof(shop.id, customer.id, attempt.id, { utr: 'CONCURRENT-UTR-1' }, buyer, audit(buyer)),
      service.submitProof(shop.id, customer.id, second.attempt.id, { utr: 'CONCURRENT-UTR-1' }, buyer, audit(buyer)),
    ]);
    const approval = (attemptId: string, amountPaise: number) => service.approve(shop.id, attemptId, { bankReceiptChecked: true, verifiedAmountPaise: amountPaise, verifiedRecipient: 'merchant@upi', notes: 'Concurrent duplicate reference review' }, shopActor, audit(shopActor));
    const results = await Promise.allSettled([approval(attempt.id, order.totalPaise), approval(second.attempt.id, secondOrder.totalPaise)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await PaymentAttemptModel.countDocuments({ shopId: shop._id, manualUtr: 'CONCURRENT-UTR-1', status: 'succeeded' })).toBe(1);
    expect(await PaymentAttemptModel.countDocuments({ shopId: shop._id, manualUtr: 'CONCURRENT-UTR-1', status: 'manual_resolution' })).toBe(1);
    expect(await ReconciliationExceptionModel.countDocuments({ shopId: shop._id, type: 'duplicate_manual_reference' })).toBeGreaterThanOrEqual(1);
  });

  it('keeps optional Razorpay unavailable while its platform feature flag is disabled', async () => {
    const { shop, customer, buyer, order } = await payable('razorpay');
    await ShopPaymentSettingsModel.create({ shopId: shop._id, razorpayEnabled: true });
    const service = createPaymentService({ cashfree: gateway, razorpay: gateway });
    expect((await service.methods(shop.id)).find((entry) => entry.method === 'razorpay')).toMatchObject({ available: false, reason: 'platform_disabled' });
    await expect(service.initiate(shop.id, customer.id, order.id, 'razorpay', 'razor-disabled-key', buyer, audit(buyer))).rejects.toMatchObject({ code: 'PAYMENT_METHOD_DISABLED' });
  });
});
