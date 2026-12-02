import request from 'supertest';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult, ProviderRefundInput, ProviderRefundResult } from '../src/integrations/payments/payment-provider.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel } from '../src/modules/payments/payment.model.js';
import { RefundRequestModel, RefundTransactionModel, RefundVerificationEventModel } from '../src/modules/refunds/refund.model.js';
import { createRefundService, processRefundReconciliationBatch } from '../src/modules/refunds/refund.service.js';
import { ReturnInspectionEventModel, ReturnItemModel, ReturnRequestModel, ShopReturnSettingsModel } from '../src/modules/returns/return.model.js';
import { returnService } from '../src/modules/returns/return.service.js';
import { ShipmentModel, ShipmentTrackingEventModel } from '../src/modules/shipments/shipment.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

class MockRefundGateway implements GatewayProvider {
  creates: ProviderRefundInput[] = [];
  createResult: ProviderRefundResult = { providerRefundId: 'refund-default', amountPaise: 1000, currency: 'INR', status: 'SUCCESS', occurredAt: new Date() };
  reconcileResult?: ProviderRefundResult;
  async createOrder(_input: ProviderOrderInput): Promise<ProviderOrderResult> { throw new Error('not used'); }
  async getPayments(_providerOrderId: string): Promise<ProviderPaymentResult[]> { return []; }
  async createRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> { this.creates.push(input); return { ...this.createResult, providerRefundId: this.creates.length === 1 ? this.createResult.providerRefundId : `${this.createResult.providerRefundId}-${this.creates.length}`, amountPaise: input.amountPaise }; }
  async getRefund(): Promise<ProviderRefundResult> { return this.reconcileResult ?? this.createResult; }
}

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const buyer = (shopId: string, customerId: string) => ({ subject: customerId, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin> | ReturnType<typeof buyer>) => ({ requestId: `returns-${new Types.ObjectId()}`, actor, shopId: actor.shopId });
let sequence = 0;

async function deliveredFixture(provider: 'cashfree' | 'razorpay' | 'direct_upi' = 'cashfree', quantity = 2, unitPricePaise = 1000) {
  sequence += 1;
  const shop = await ShopModel.create({ name: `Returns ${sequence}`, slug: `returns-${sequence}`, status: 'active' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `returns-${sequence}@example.com`, passwordHash: 'unused-hash', displayName: 'Return Buyer' });
  const productId = new Types.ObjectId();
  const inventory = await InventoryItemModel.create({ shopId: shop._id, productId, stockOnHand: 5 });
  const lineId = new Types.ObjectId();
  const order = await OrderModel.create({
    shopId: shop._id, customerId: customer._id, orderNumber: `RET-${sequence}`, status: 'delivered', paymentStatus: 'paid', fulfillmentStatus: 'delivered',
    paymentMethod: provider === 'cashfree' ? 'cashfree_upi' : provider, deliveryAddress: { recipientName: 'Return Buyer', phone: '9876543210', line1: '1 Return Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' },
    lines: [{ _id: lineId, productId, inventoryItemId: inventory._id, name: 'Return product', sku: `RET-${sequence}`, quantity, unitPricePaise, lineTotalPaise: quantity * unitPricePaise }],
    subtotalPaise: quantity * unitPricePaise, shippingPaise: 0, discountPaise: 0, taxPaise: 0, totalPaise: quantity * unitPricePaise, reservationExpiresAt: new Date(Date.now() - 60_000),
  });
  await ShipmentModel.create({ shopId: shop._id, orderId: order._id, customerId: customer._id, direction: 'forward', fulfillmentType: 'manual_delivery', carrierIdentifier: 'manual', courierName: 'Test courier', status: 'delivered', deliveredAt: new Date(), deliveryAddress: order.deliveryAddress, items: [{ orderLineId: lineId, productId, name: 'Return product', sku: `RET-${sequence}`, quantity }] });
  const attempt = await PaymentAttemptModel.create({ shopId: shop._id, customerId: customer._id, orderId: order._id, method: provider === 'cashfree' ? 'cashfree_upi' : provider, provider, status: 'succeeded', amountPaise: order.totalPaise, currency: 'INR', idempotencyKey: `payment-${sequence}`, providerOrderId: `provider-order-${sequence}`, providerPaymentId: `provider-payment-${sequence}`, ...(provider === 'direct_upi' ? { verifiedAmountPaise: order.totalPaise } : {}) });
  await PaymentTransactionModel.create({ shopId: shop._id, orderId: order._id, attemptId: attempt._id, provider, providerTransactionId: `payment-transaction-${sequence}`, type: provider === 'direct_upi' ? 'manual_approval' : 'payment_success', amountPaise: order.totalPaise, currency: 'INR', evidenceHash: `evidence-${sequence}`, occurredAt: new Date() });
  await ShopReturnSettingsModel.create({ shopId: shop._id, enabled: true, returnWindowDays: 30, requireApproval: true, gatewayRefundsEnabled: true, reversePickupEnabled: true, revision: 1 });
  return { shop, customer, order, lineId, inventory, customerActor: buyer(shop.id, customer.id), adminActor: admin(shop.id) };
}

async function requested(provider: 'cashfree' | 'razorpay' | 'direct_upi' = 'cashfree', returnQuantity = 1, orderQuantity = 2, unitPricePaise = 1000) {
  const fixture = await deliveredFixture(provider, orderQuantity, unitPricePaise);
  const result = await returnService.create(fixture.shop.id, fixture.customer.id, { orderId: fixture.order.id, reason: 'No longer needed', items: [{ orderLineId: fixture.lineId.toString(), quantity: returnQuantity }], evidence: [] }, fixture.customerActor, audit(fixture.customerActor));
  return { ...fixture, returnRequest: result, returnId: String(result._id), returnItemId: String(result.items[0]!._id) };
}

async function inspected(provider: 'cashfree' | 'razorpay' | 'direct_upi' = 'cashfree', returnQuantity = 1, orderQuantity = 2, unitPricePaise = 1000) {
  const fixture = await requested(provider, returnQuantity, orderQuantity, unitPricePaise);
  await returnService.decide(fixture.shop.id, fixture.returnId, { decision: 'approved', reason: 'Eligible return' }, fixture.adminActor, audit(fixture.adminActor));
  await returnService.transition(fixture.shop.id, fixture.returnId, 'received', 'Received at shop', fixture.adminActor, audit(fixture.adminActor));
  await returnService.inspect(fixture.shop.id, fixture.returnId, { items: [{ returnItemId: fixture.returnItemId, condition: 'resellable', disposition: 'restock', quantity: returnQuantity, evidence: [] }] }, fixture.adminActor, audit(fixture.adminActor));
  return fixture;
}

describe('Phase 6 Milestone 3 returns and refunds', () => {
  it('enforces delivered eligibility, partial quantities, duplicate requests, over-return prevention and tenant isolation', async () => {
    const first = await requested('cashfree', 1, 2);
    await expect(returnService.create(first.shop.id, first.customer.id, { orderId: first.order.id, reason: 'No longer needed', items: [{ orderLineId: first.lineId.toString(), quantity: 1 }], evidence: [] }, first.customerActor, audit(first.customerActor))).rejects.toMatchObject({ code: 'DUPLICATE_RETURN_REQUEST' });
    const other = await deliveredFixture();
    await expect(returnService.detail(other.shop.id, first.returnId)).rejects.toMatchObject({ code: 'RETURN_NOT_FOUND' });
    await expect(returnService.create(first.shop.id, first.customer.id, { orderId: first.order.id, reason: 'Too many', items: [{ orderLineId: first.lineId.toString(), quantity: 2 }], evidence: [] }, first.customerActor, audit(first.customerActor))).rejects.toMatchObject({ code: 'RETURN_QUANTITY_EXCEEDED' });
    const remaining = await returnService.create(first.shop.id, first.customer.id, { orderId: first.order.id, reason: 'Remaining item', description: 'Second partial quantity', items: [{ orderLineId: first.lineId.toString(), quantity: 1 }], evidence: [] }, first.customerActor, audit(first.customerActor));
    expect(remaining.items[0]?.quantity).toBe(1);
    await ShipmentModel.updateMany({ orderId: other.order._id }, { $set: { status: 'in_transit' }, $unset: { deliveredAt: 1 } });
    await expect(returnService.create(other.shop.id, other.customer.id, { orderId: other.order.id, reason: 'Not delivered', items: [{ orderLineId: other.lineId.toString(), quantity: 1 }], evidence: [] }, other.customerActor, audit(other.customerActor))).rejects.toMatchObject({ code: 'RETURN_NOT_ELIGIBLE' });
  }, 10_000);

  it('enforces decisions and transitions, unauthorized HTTP access, reverse pickup lifecycle and RTO distinctions', async () => {
    const fixture = await requested();
    const unauthorized = await request(app).get('/api/v1/tenant/admin/returns').set('host', `${fixture.shop.slug}.localhost`);
    expect(unauthorized.status).toBe(401);
    const unauthorizedDecision = await request(app).post(`/api/v1/tenant/admin/returns/${fixture.returnId}/decision`).set('host', `${fixture.shop.slug}.localhost`).send({ decision: 'approved', reason: 'Unauthorized' });
    expect(unauthorizedDecision.status).toBe(401);
    await expect(returnService.transition(fixture.shop.id, fixture.returnId, 'approved', undefined, fixture.adminActor, audit(fixture.adminActor))).rejects.toMatchObject({ code: 'DEDICATED_RETURN_WORKFLOW_REQUIRED' });
    await returnService.decide(fixture.shop.id, fixture.returnId, { decision: 'approved', reason: 'Within policy', notes: 'Manual pickup' }, fixture.adminActor, audit(fixture.adminActor));
    await expect(returnService.decide(fixture.shop.id, fixture.returnId, { decision: 'rejected', reason: 'Changed mind' }, fixture.adminActor, audit(fixture.adminActor))).rejects.toMatchObject({ code: 'RETURN_ALREADY_DECIDED' });
    await returnService.createReverseShipment(fixture.shop.id, fixture.returnId, { fulfillmentType: 'manual_delivery', courierName: 'Reverse courier' }, fixture.adminActor, audit(fixture.adminActor));
    await returnService.updateReverseShipment(fixture.shop.id, fixture.returnId, 'in_transit', 'Collected', fixture.adminActor, audit(fixture.adminActor));
    await returnService.updateReverseShipment(fixture.shop.id, fixture.returnId, 'rto_initiated', 'Pickup returning to customer', fixture.adminActor, audit(fixture.adminActor));
    await returnService.updateReverseShipment(fixture.shop.id, fixture.returnId, 'rto_received', 'Customer received failed pickup', fixture.adminActor, audit(fixture.adminActor));
    await returnService.updateReverseShipment(fixture.shop.id, fixture.returnId, 'in_transit', 'Re-collected', fixture.adminActor, audit(fixture.adminActor));
    const completed = await returnService.updateReverseShipment(fixture.shop.id, fixture.returnId, 'delivered', 'Received by shop', fixture.adminActor, audit(fixture.adminActor));
    expect(completed.status).toBe('received');
    expect(await ShipmentTrackingEventModel.countDocuments({ shipmentId: completed.reverseShipmentId })).toBe(6);
  });

  it('restocks only after inspection, prevents duplicate movements and separates damaged/non-resellable stock', async () => {
    const fixture = await requested('cashfree', 1, 2);
    const before = (await InventoryItemModel.findById(fixture.inventory._id))!.stockOnHand;
    await returnService.decide(fixture.shop.id, fixture.returnId, { decision: 'approved', reason: 'Approved' }, fixture.adminActor, audit(fixture.adminActor));
    expect((await InventoryItemModel.findById(fixture.inventory._id))!.stockOnHand).toBe(before);
    await returnService.transition(fixture.shop.id, fixture.returnId, 'received', undefined, fixture.adminActor, audit(fixture.adminActor));
    await returnService.inspect(fixture.shop.id, fixture.returnId, { items: [{ returnItemId: fixture.returnItemId, condition: 'resellable', disposition: 'restock', quantity: 1, evidence: [] }] }, fixture.adminActor, audit(fixture.adminActor));
    expect((await InventoryItemModel.findById(fixture.inventory._id))!.stockOnHand).toBe(before + 1);
    await expect(returnService.inspect(fixture.shop.id, fixture.returnId, { items: [{ returnItemId: fixture.returnItemId, condition: 'resellable', disposition: 'restock', quantity: 1, evidence: [] }] }, fixture.adminActor, audit(fixture.adminActor))).rejects.toMatchObject({ code: 'RETURN_NOT_INSPECTABLE' });
    expect(await InventoryMovementModel.countDocuments({ note: `Authorized return inspection ${fixture.returnId}` })).toBe(1);
    const damaged = await requested('cashfree', 1, 1);
    await returnService.decide(damaged.shop.id, damaged.returnId, { decision: 'approved', reason: 'Approved' }, damaged.adminActor, audit(damaged.adminActor));
    await returnService.transition(damaged.shop.id, damaged.returnId, 'received', undefined, damaged.adminActor, audit(damaged.adminActor));
    await returnService.inspect(damaged.shop.id, damaged.returnId, { items: [{ returnItemId: damaged.returnItemId, condition: 'damaged', disposition: 'damaged_stock', quantity: 1, evidence: [] }] }, damaged.adminActor, audit(damaged.adminActor));
    const damagedInventory = await InventoryItemModel.findById(damaged.inventory._id);
    expect(damagedInventory?.damagedStock).toBe(1);
    expect(damagedInventory?.stockOnHand).toBe(5);
    expect(await ReturnInspectionEventModel.countDocuments({ returnRequestId: damaged.returnId })).toBe(1);
  });

  it('creates idempotent Cashfree refunds, preserves original financial history and enforces partial refund limits', async () => {
    const fixture = await inspected('cashfree', 2, 2, 1000);
    const gateway = new MockRefundGateway(); gateway.createResult = { providerRefundId: 'cf-refund-1', amountPaise: 1000, currency: 'INR', status: 'SUCCESS', occurredAt: new Date() };
    const service = createRefundService({ cashfree: gateway, razorpay: gateway });
    const first = await service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'cashfree-refund-one' }, fixture.adminActor, audit(fixture.adminActor));
    const duplicate = await service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'cashfree-refund-one' }, fixture.adminActor, audit(fixture.adminActor));
    expect(String(duplicate?._id)).toBe(String(first?._id)); expect(gateway.creates).toHaveLength(1);
    await service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'cashfree-refund-two' }, fixture.adminActor, audit(fixture.adminActor));
    await expect(service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1, idempotencyKey: 'cashfree-refund-over' }, fixture.adminActor, audit(fixture.adminActor))).rejects.toMatchObject({ code: 'REFUND_EXCEEDS_RETURN_VALUE' });
    expect(await RefundTransactionModel.countDocuments({ orderId: fixture.order._id, type: 'provider_succeeded' })).toBe(2);
    expect(await PaymentTransactionModel.countDocuments({ orderId: fixture.order._id })).toBe(1);
    expect((await OrderModel.findById(fixture.order._id))?.paymentStatus).toBe('paid');
  });

  it('keeps Razorpay refunds pending until provider reconciliation and blocks concurrent over-refunds', async () => {
    const fixture = await inspected('razorpay', 1, 1, 1000);
    const gateway = new MockRefundGateway(); gateway.createResult = { providerRefundId: 'rz-refund-1', amountPaise: 1000, currency: 'INR', status: 'pending', occurredAt: new Date() };
    gateway.reconcileResult = { providerRefundId: 'rz-refund-1', amountPaise: 1000, currency: 'INR', status: 'processed', occurredAt: new Date() };
    const service = createRefundService({ cashfree: gateway, razorpay: gateway });
    const outcomes = await Promise.allSettled([
      service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'razorpay-concurrent-a' }, fixture.adminActor, audit(fixture.adminActor)),
      service.initiate(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'razorpay-concurrent-b' }, fixture.adminActor, audit(fixture.adminActor)),
    ]);
    expect(outcomes.filter((value) => value.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((value) => value.status === 'rejected')).toHaveLength(1);
    const refund = await RefundRequestModel.findOne({ orderId: fixture.order._id }); expect(refund?.status).toBe('processing');
    await RefundRequestModel.updateOne({ _id: refund!._id }, { $set: { nextReconciliationAt: new Date(0) } });
    expect(await processRefundReconciliationBatch({ cashfree: gateway, razorpay: gateway })).toBe(1);
    expect((await RefundRequestModel.findById(refund!._id))?.status).toBe('succeeded');
    expect(await RefundVerificationEventModel.countDocuments({ refundRequestId: refund!._id })).toBe(2);
  });

  it('requires Direct UPI refund evidence, verifier identity and respects captured limits', async () => {
    const fixture = await inspected('direct_upi', 1, 1, 1000);
    const gateway = new MockRefundGateway(); const service = createRefundService({ cashfree: gateway, razorpay: gateway });
    await expect(service.recordManual(fixture.shop.id, fixture.returnId, { amountPaise: 1001, idempotencyKey: 'manual-over-limit', reference: 'UTR-RETURN-001', evidenceReference: 'bank-receipt-1', bankReceiptChecked: true, notes: 'Checked bank statement' }, fixture.adminActor, audit(fixture.adminActor))).rejects.toMatchObject({ code: 'REFUND_EXCEEDS_RETURN_VALUE' });
    const refund = await service.recordManual(fixture.shop.id, fixture.returnId, { amountPaise: 1000, idempotencyKey: 'manual-refund-valid', reference: 'UTR-RETURN-002', evidenceReference: 'bank-receipt-2', bankReceiptChecked: true, notes: 'Actual outgoing UPI refund verified' }, fixture.adminActor, audit(fixture.adminActor));
    expect(refund?.status).toBe('succeeded'); expect(String(refund?.verifierId)).toBe(fixture.adminActor.subject);
    expect(await RefundTransactionModel.countDocuments({ refundRequestId: refund?._id, type: 'manual_succeeded' })).toBe(1);
    expect((await ReturnRequestModel.findById(fixture.returnId))?.refundStatus).toBe('succeeded');
    expect(await ReturnItemModel.countDocuments({ returnRequestId: fixture.returnId })).toBe(1);
    const limited = await inspected('direct_upi', 1, 1, 1000);
    const limitedAttempt = await PaymentAttemptModel.findOne({ orderId: limited.order._id });
    await RefundRequestModel.create({ shopId: limited.shop._id, orderId: limited.order._id, returnRequestId: new Types.ObjectId(), customerId: limited.customer._id, paymentAttemptId: limitedAttempt!._id, provider: 'direct_upi', status: 'succeeded', amountPaise: 600, idempotencyKey: 'prior-independent-refund', providerRefundId: `prior-utr-${sequence}` });
    await expect(service.recordManual(limited.shop.id, limited.returnId, { amountPaise: 500, idempotencyKey: 'manual-captured-over', reference: `UTR-CAPTURED-${sequence}`, evidenceReference: 'bank-receipt-captured', bankReceiptChecked: true, notes: 'Checked against captured balance' }, limited.adminActor, audit(limited.adminActor))).rejects.toMatchObject({ code: 'REFUND_EXCEEDS_CAPTURED_AMOUNT' });
  });
});
