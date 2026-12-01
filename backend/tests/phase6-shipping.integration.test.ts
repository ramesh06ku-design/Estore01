import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import type { GatewayProvider, ProviderOrderInput, ProviderOrderResult, ProviderPaymentResult } from '../src/integrations/payments/payment-provider.js';
import { app } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { cartService } from '../src/modules/carts/cart.service.js';
import { InventoryItemModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { ShopPaymentSettingsModel } from '../src/modules/payments/payment.model.js';
import { createPaymentService } from '../src/modules/payments/payment.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ShippingZoneModel } from '../src/modules/shipping/shipping.model.js';
import { shippingService } from '../src/modules/shipping/shipping.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

class MockGateway implements GatewayProvider {
  creates: ProviderOrderInput[] = [];
  async createOrder(input: ProviderOrderInput): Promise<ProviderOrderResult> {
    this.creates.push(input);
    return { providerOrderId: input.providerOrderId, paymentSessionId: `session-${input.providerOrderId}`, amountPaise: input.amountPaise, currency: 'INR', status: 'ACTIVE' };
  }
  async getPayments(_providerOrderId: string): Promise<ProviderPaymentResult[]> { return []; }
}

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const customerActor = (shopId: string, subject: string) => ({ subject, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin> | ReturnType<typeof customerActor>, requestId = 'phase6-shipping') => ({ requestId, actor, shopId: actor.shopId });
const address = { recipientName: 'Buyer', phone: '9876543210', line1: '1 Main Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' as const };
const baseSettings = {
  shippingEnabled: true,
  defaultShippingChargePaise: 500,
  freeShippingThresholdPaise: 5_000,
  minimumOrderValuePaise: 500,
  supportedPincodes: ['400001'],
  excludedPincodes: ['400002'],
  storePickup: { enabled: false, chargePaise: 0 },
};

async function ownerToken(shopId: Types.ObjectId, slug: string): Promise<string> {
  await ShopMemberModel.create({
    shopId, emailNormalized: `owner@${slug}.test`, passwordHash: await hashPassword('StrongPassword123!'),
    displayName: 'Owner', role: 'shop_owner',
  });
  const response = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', `${slug}.localhost`).send({
    email: `owner@${slug}.test`, password: 'StrongPassword123!',
  });
  return String(response.body.data.accessToken);
}

async function customerAccount(slug: string, email: string) {
  const response = await request(app).post('/api/v1/tenant/auth/customers/register').set('host', `${slug}.localhost`).send({
    email, password: 'StrongPassword123!', displayName: 'Customer',
  });
  return { token: String(response.body.data.accessToken), id: String(response.body.data.customer.id) };
}

async function stockedProduct(shopId: string, slug: string, pricePaise = 2_000) {
  const actor = admin(shopId);
  const product = await catalogService.create(shopId, {
    name: slug, slug, categoryIds: [], productType: 'simple', basePricePaise: pricePaise,
    sku: `${slug}-SKU`, options: [], tags: [],
  }, actor, audit(actor));
  await InventoryItemModel.updateOne({ shopId, productId: product._id }, { $set: { stockOnHand: 20 } });
  await catalogService.transition(shopId, product.id, 'published', actor, audit(actor));
  return product;
}

describe('Phase 6 shipping settings and serviceability', () => {
  it('provides tenant-scoped settings and zone CRUD with authorization and ambiguity prevention', async () => {
    const [shopA, shopB] = await ShopModel.create([
      { name: 'Shipping A', slug: 'shipping-a', status: 'active' },
      { name: 'Shipping B', slug: 'shipping-b', status: 'active' },
    ]);
    const [ownerA, ownerB, customerA] = await Promise.all([
      ownerToken(shopA._id, shopA.slug), ownerToken(shopB._id, shopB.slug), customerAccount(shopA.slug, 'shipping-a@example.com'),
    ]);
    const endpoint = '/api/v1/tenant/admin/shipping/settings';
    expect((await request(app).put(endpoint).set('host', 'shipping-a.localhost').send(baseSettings)).status).toBe(401);
    expect((await request(app).put(endpoint).set('host', 'shipping-a.localhost').set('authorization', `Bearer ${customerA.token}`).send(baseSettings)).status).toBe(403);
    expect((await request(app).put(endpoint).set('host', 'shipping-b.localhost').set('authorization', `Bearer ${ownerA}`).send(baseSettings)).status).toBe(403);

    const saved = await request(app).put(endpoint).set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`).send(baseSettings);
    expect(saved.status).toBe(200);
    expect(saved.body.data.defaultShippingChargePaise).toBe(500);
    expect((await request(app).get(endpoint).set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`)).body.data.supportedPincodes).toEqual(['400001']);

    const created = await request(app).post('/api/v1/tenant/admin/shipping/zones').set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`).send({
      name: 'Mumbai Core', pincodes: ['400001'], shippingChargePaise: 250, deliveryEstimate: { minDays: 1, maxDays: 3 },
    });
    expect(created.status).toBe(201);
    const zoneId = String(created.body.data._id);
    const overlap = await request(app).post('/api/v1/tenant/admin/shipping/zones').set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`).send({
      name: 'Overlapping', pincodes: ['400001'], shippingChargePaise: 300,
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('SHIPPING_ZONE_CONFLICT');
    expect((await request(app).patch(`/api/v1/tenant/admin/shipping/zones/${zoneId}`).set('host', 'shipping-b.localhost').set('authorization', `Bearer ${ownerB}`).send({ shippingChargePaise: 900 })).status).toBe(404);
    const updated = await request(app).patch(`/api/v1/tenant/admin/shipping/zones/${zoneId}`).set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`).send({ shippingChargePaise: 275 });
    expect(updated.body.data.shippingChargePaise).toBe(275);
    expect((await request(app).get('/api/v1/tenant/admin/shipping/zones').set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`)).body.data).toHaveLength(1);
    expect((await request(app).delete(`/api/v1/tenant/admin/shipping/zones/${zoneId}`).set('host', 'shipping-a.localhost').set('authorization', `Bearer ${ownerA}`)).status).toBe(204);
    expect(await ShippingZoneModel.countDocuments({ shopId: shopA._id, status: 'archived' })).toBe(1);
  });

  it('validates settings and zones against contradictory pincode rules', async () => {
    const shop = await ShopModel.create({ name: 'Shipping Validation', slug: 'shipping-validation', status: 'active' });
    const owner = await ownerToken(shop._id, shop.slug);
    const invalid = await request(app).put('/api/v1/tenant/admin/shipping/settings').set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${owner}`).send({
      ...baseSettings, supportedPincodes: ['400001'], excludedPincodes: ['400001'],
    });
    expect(invalid.status).toBe(400);
    await shippingService.updateSettings(shop.id, baseSettings, admin(shop.id), audit(admin(shop.id)));
    const excludedZone = await request(app).post('/api/v1/tenant/admin/shipping/zones').set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${owner}`).send({
      name: 'Excluded', pincodes: ['400002'], shippingChargePaise: 100,
    });
    expect(excludedZone.status).toBe(409);
    expect(excludedZone.body.error.code).toBe('SHIPPING_ZONE_PINCODE_EXCLUDED');
  });

  it('quotes zone charges, exclusion and allowlist precedence, free shipping, and invalid pincodes', async () => {
    const shop = await ShopModel.create({ name: 'Quote Shop', slug: 'quote-shop', status: 'active' });
    const buyer = await customerAccount(shop.slug, 'quote@example.com');
    const actor = admin(shop.id);
    await shippingService.updateSettings(shop.id, {
      ...baseSettings,
      supportedPincodes: ['400001', '400003'],
      defaultDeliveryEstimate: { minDays: 4, maxDays: 7 },
    }, actor, audit(actor));
    await shippingService.createZone(shop.id, { name: 'Core', pincodes: ['400001'], shippingChargePaise: 250, deliveryEstimate: { minDays: 1, maxDays: 2 } }, actor, audit(actor));
    const product = await stockedProduct(shop.id, 'quote-product');
    await cartService.add(shop.id, buyer.id, { productId: product.id, quantity: 1 });
    const quoteEndpoint = '/api/v1/tenant/customer/shipping/quote';
    const valid = await request(app).post(quoteEndpoint).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${buyer.token}`).send({ deliveryAddress: address });
    expect(valid.status).toBe(200);
    expect(valid.body.data.methods[0]).toMatchObject({ method: 'delivery', chargePaise: 250, zoneName: 'Core', estimatedDeliveryDays: { min: 1, max: 2 } });
    expect(valid.body.data.configuration).toBeUndefined();
    const fallback = await request(app).post(quoteEndpoint).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${buyer.token}`).send({ deliveryAddress: { ...address, postalCode: '400003' } });
    expect(fallback.body.data.methods[0]).toMatchObject({ chargePaise: 500, estimatedDeliveryDays: { min: 4, max: 7 } });
    const excluded = await request(app).post(quoteEndpoint).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${buyer.token}`).send({ deliveryAddress: { ...address, postalCode: '400002' } });
    expect(excluded.body.data.unserviceableReason.code).toBe('PINCODE_EXCLUDED');
    const outside = await request(app).post(quoteEndpoint).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${buyer.token}`).send({ deliveryAddress: { ...address, postalCode: '500001' } });
    expect(outside.body.data.unserviceableReason.code).toBe('PINCODE_NOT_SUPPORTED');
    expect((await request(app).post(quoteEndpoint).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${buyer.token}`).send({ deliveryAddress: { ...address, postalCode: '123' } })).status).toBe(400);

    await shippingService.updateSettings(shop.id, { ...baseSettings, freeShippingThresholdPaise: 2_000 }, actor, audit(actor));
    const free = await shippingService.quoteCart(shop.id, buyer.id, { deliveryAddress: address });
    expect(free.methods[0]).toMatchObject({ chargePaise: 0, freeShippingApplied: true });
  });

  it('enforces minimum order value and disabled methods while keeping configured pickup available', async () => {
    const shop = await ShopModel.create({ name: 'Pickup Shop', slug: 'pickup-shop', status: 'active' });
    const buyer = await customerAccount(shop.slug, 'pickup@example.com');
    const product = await stockedProduct(shop.id, 'pickup-product', 400);
    await cartService.add(shop.id, buyer.id, { productId: product.id, quantity: 1 });
    const actor = admin(shop.id);
    await shippingService.updateSettings(shop.id, { ...baseSettings, minimumOrderValuePaise: 500 }, actor, audit(actor));
    const belowMinimum = await shippingService.quoteCart(shop.id, buyer.id, { deliveryAddress: address });
    expect(belowMinimum.unserviceableReason).toMatchObject({ code: 'MINIMUM_ORDER_NOT_MET', minimumOrderValuePaise: 500 });
    await shippingService.updateSettings(shop.id, {
      ...baseSettings, shippingEnabled: false, minimumOrderValuePaise: 0,
      storePickup: { enabled: true, chargePaise: 50, estimatedReadyDays: 1 },
    }, actor, audit(actor));
    const pickup = await shippingService.quoteCart(shop.id, buyer.id, { deliveryAddress: address });
    expect(pickup.methods).toEqual([expect.objectContaining({ method: 'store_pickup', chargePaise: 50, estimatedReadyDays: 1 })]);
    await shippingService.updateSettings(shop.id, { ...baseSettings, shippingEnabled: false, minimumOrderValuePaise: 0 }, actor, audit(actor));
    expect((await shippingService.quoteCart(shop.id, buyer.id, { deliveryAddress: address })).unserviceableReason?.code).toBe('SHIPPING_DISABLED');
  });
});

describe('Phase 6 checkout shipping integration', () => {
  it('recalculates server-side shipping, snapshots it immutably, preserves idempotency, and keeps payment amounts consistent', async () => {
    const shop = await ShopModel.create({ name: 'Checkout Shipping', slug: 'checkout-shipping', status: 'active' });
    const customer = await customerAccount(shop.slug, 'checkout-shipping@example.com');
    const actor = admin(shop.id);
    await shippingService.updateSettings(shop.id, baseSettings, actor, audit(actor));
    const zone = await shippingService.createZone(shop.id, { name: 'Checkout Core', pincodes: ['400001'], shippingChargePaise: 300, deliveryEstimate: { minDays: 2, maxDays: 4 } }, actor, audit(actor));
    const product = await stockedProduct(shop.id, 'shipping-checkout-product', 1_000);
    await cartService.add(shop.id, customer.id, { productId: product.id, quantity: 2 });

    const manipulated = await request(app).post('/api/v1/tenant/customer/checkout/orders').set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${customer.token}`).set('idempotency-key', 'shipping-manipulated-key').send({
      deliveryAddress: address, shippingMethod: 'delivery', shippingPaise: 0, paymentMethod: 'cashfree_upi',
    });
    expect(manipulated.status).toBe(400);

    const buyer = customerActor(shop.id, customer.id);
    const checkoutInput = { deliveryAddress: address, shippingMethod: 'delivery' as const, paymentMethod: 'cashfree_upi' as const };
    const order = await orderService.place(shop.id, customer.id, 'shipping-order-key', checkoutInput, buyer, audit(buyer));
    expect(order.subtotalPaise).toBe(2_000);
    expect(order.shippingPaise).toBe(300);
    expect(order.totalPaise).toBe(2_300);
    expect(order.shippingSnapshot).toMatchObject({ method: 'delivery', chargePaise: 300, pincode: '400001', zoneName: 'Checkout Core', estimatedDeliveryDays: { min: 2, max: 4 } });

    await shippingService.updateZone(shop.id, zone.id, { shippingChargePaise: 900 }, actor, audit(actor));
    const repeated = await orderService.place(shop.id, customer.id, 'shipping-order-key', checkoutInput, buyer, audit(buyer));
    expect(repeated.id).toBe(order.id);
    expect(repeated.shippingPaise).toBe(300);
    expect((await OrderModel.findById(order._id))?.shippingSnapshot?.chargePaise).toBe(300);

    const gateway = new MockGateway();
    const paymentService = createPaymentService({ cashfree: gateway, razorpay: gateway });
    await ShopPaymentSettingsModel.create({ shopId: shop._id, cashfreeUpiEnabled: true });
    const payment = await paymentService.initiate(shop.id, customer.id, order.id, 'cashfree_upi', 'shipping-payment-key', buyer, audit(buyer));
    expect(payment.attempt.amountPaise).toBe(2_300);
    expect(gateway.creates[0]?.amountPaise).toBe(2_300);
  });

  it('aborts checkout and leaves no partial writes when the destination is unserviceable', async () => {
    const shop = await ShopModel.create({ name: 'Blocked Checkout', slug: 'blocked-checkout', status: 'active' });
    const customer = await customerAccount(shop.slug, 'blocked-checkout@example.com');
    const actor = admin(shop.id);
    await shippingService.updateSettings(shop.id, baseSettings, actor, audit(actor));
    const product = await stockedProduct(shop.id, 'blocked-product', 1_000);
    await cartService.add(shop.id, customer.id, { productId: product.id, quantity: 1 });
    const buyer = customerActor(shop.id, customer.id);
    await expect(orderService.place(shop.id, customer.id, 'blocked-shipping-key', {
      deliveryAddress: { ...address, postalCode: '400002' }, paymentMethod: 'direct_upi',
    }, buyer, audit(buyer))).rejects.toMatchObject({ code: 'PINCODE_EXCLUDED' });
    expect(await OrderModel.countDocuments({ shopId: shop._id })).toBe(0);
    expect((await InventoryItemModel.findOne({ shopId: shop._id, productId: product._id }))?.reservedStock).toBe(0);
    expect((await cartService.get(shop.id, customer.id)).lines).toHaveLength(1);
  });
});
