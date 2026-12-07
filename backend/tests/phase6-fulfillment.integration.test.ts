import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { app } from '../src/app.js';
import type { ShippingProvider } from '../src/integrations/shipping/shipping-provider.js';
import { MockShiprocketProvider } from '../src/integrations/shipping/shiprocket.provider.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { cartService } from '../src/modules/carts/cart.service.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../src/modules/inventory/inventory.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { finalizeOrderReservations, orderService } from '../src/modules/orders/order.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { shippingService } from '../src/modules/shipping/shipping.service.js';
import { CarrierWebhookEventModel, ShipmentModel, ShipmentTrackingEventModel } from '../src/modules/shipments/shipment.model.js';
import { createShipmentService, processShipmentReconciliationBatch, shipmentService } from '../src/modules/shipments/shipment.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const customerActor = (shopId: string, subject: string) => ({ subject, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin> | ReturnType<typeof customerActor>, requestId = 'phase6-fulfillment') => ({ requestId, actor, shopId: actor.shopId });
const address = { recipientName: 'Buyer', phone: '9876543210', line1: '1 Main Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' as const };
let sequence = 0;

async function orderFixture(quantity = 3, paid = true, pickup = false) {
  sequence += 1;
  const slug = `fulfillment-${sequence}`;
  const shop = await ShopModel.create({ name: `Fulfillment ${sequence}`, slug, status: 'active' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `buyer-${sequence}@example.com`, passwordHash: 'unused-test-hash', displayName: 'Buyer' });
  const shopActor = admin(shop.id);
  if (pickup) await shippingService.updateSettings(shop.id, {
    shippingEnabled: false, defaultShippingChargePaise: 0, supportedPincodes: [], excludedPincodes: [],
    storePickup: { enabled: true, chargePaise: 0 },
  }, shopActor, audit(shopActor));
  const product = await catalogService.create(shop.id, {
    name: `Product ${sequence}`, slug: `product-${sequence}`, categoryIds: [], productType: 'simple',
    basePricePaise: 1_000, sku: `FUL-${sequence}`, options: [], tags: [],
  }, shopActor, audit(shopActor));
  await InventoryItemModel.updateOne({ shopId: shop._id, productId: product._id }, { $set: { stockOnHand: 10 } });
  await catalogService.transition(shop.id, product.id, 'published', shopActor, audit(shopActor));
  await cartService.add(shop.id, customer.id, { productId: product.id, quantity });
  const buyer = customerActor(shop.id, customer.id);
  const order = await orderService.place(shop.id, customer.id, `fulfillment-order-${sequence}`, {
    deliveryAddress: address, shippingMethod: pickup ? 'store_pickup' : 'delivery', paymentMethod: 'cashfree_upi',
  }, buyer, audit(buyer));
  if (paid) await finalizeOrderReservations(shop.id, order.id, audit(buyer));
  return { shop, customer, product, order: await OrderModel.findById(order._id).orFail(), shopActor, buyer };
}

async function ownerToken(shopId: Types.ObjectId, slug: string): Promise<string> {
  await ShopMemberModel.create({ shopId, emailNormalized: `owner@${slug}.test`, passwordHash: await hashPassword('StrongPassword123!'), displayName: 'Owner', role: 'shop_owner' });
  const response = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', `${slug}.localhost`).send({ email: `owner@${slug}.test`, password: 'StrongPassword123!' });
  return String(response.body.data.accessToken);
}

function manualInput(order: InstanceType<typeof OrderModel>, quantity: number) {
  return { orderId: order.id, fulfillmentType: 'manual_delivery' as const, items: [{ orderLineId: String(order.lines[0]!._id), quantity }], courierName: 'Manual Courier', awbNumber: `AWB-${new Types.ObjectId()}` };
}

describe('Phase 6 manual fulfillment', () => {
  it('creates partial shipments without inventory duplication and rejects unpaid or over-allocated quantities', async () => {
    const unpaid = await orderFixture(1, false);
    await expect(shipmentService.create(unpaid.shop.id, manualInput(unpaid.order, 1), unpaid.shopActor, audit(unpaid.shopActor))).rejects.toMatchObject({ code: 'ORDER_NOT_FULFILLABLE' });

    const fixture = await orderFixture(3);
    const movementCount = await InventoryMovementModel.countDocuments({ shopId: fixture.shop._id, reason: 'sale' });
    const first = await shipmentService.create(fixture.shop.id, manualInput(fixture.order, 1), fixture.shopActor, audit(fixture.shopActor));
    const second = await shipmentService.create(fixture.shop.id, manualInput(fixture.order, 2), fixture.shopActor, audit(fixture.shopActor));
    await expect(orderService.adminTransition(fixture.shop.id, fixture.order.id, 'cancelled', undefined, fixture.shopActor, audit(fixture.shopActor))).rejects.toMatchObject({ code: 'SHIPMENT_CANCELLATION_REQUIRES_RESOLUTION' });
    await expect(shipmentService.create(fixture.shop.id, manualInput(fixture.order, 1), fixture.shopActor, audit(fixture.shopActor))).rejects.toMatchObject({ code: 'SHIPMENT_QUANTITY_EXCEEDED' });
    expect(first.items[0]?.quantity).toBe(1);
    expect(second.items[0]?.quantity).toBe(2);
    expect(await InventoryMovementModel.countDocuments({ shopId: fixture.shop._id, reason: 'sale' })).toBe(movementCount);
    expect((await InventoryItemModel.findOne({ shopId: fixture.shop._id, productId: fixture.product._id }))?.stockOnHand).toBe(7);

    const concurrent = await orderFixture(1);
    const race = await Promise.allSettled([
      shipmentService.create(concurrent.shop.id, manualInput(concurrent.order, 1), concurrent.shopActor, audit(concurrent.shopActor, 'allocation-a')),
      shipmentService.create(concurrent.shop.id, manualInput(concurrent.order, 1), concurrent.shopActor, audit(concurrent.shopActor, 'allocation-b')),
    ]);
    expect(race.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(race.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await ShipmentModel.countDocuments({ shopId: concurrent.shop._id })).toBe(1);
  }, 10_000);

  it('enforces transitions, aggregates partial delivery once, and preserves RTO without refund or restock', async () => {
    const fixture = await orderFixture(3);
    const first = await shipmentService.create(fixture.shop.id, manualInput(fixture.order, 1), fixture.shopActor, audit(fixture.shopActor));
    const second = await shipmentService.create(fixture.shop.id, manualInput(fixture.order, 2), fixture.shopActor, audit(fixture.shopActor));
    await expect(shipmentService.transition(fixture.shop.id, first.id, { status: 'delivered' }, fixture.shopActor, audit(fixture.shopActor))).rejects.toMatchObject({ code: 'INVALID_SHIPMENT_TRANSITION' });
    for (const status of ['packed', 'dispatched', 'delivered'] as const) await shipmentService.transition(fixture.shop.id, first.id, { status }, fixture.shopActor, audit(fixture.shopActor));
    const deliveryEvents = await ShipmentTrackingEventModel.countDocuments({ shipmentId: first._id, status: 'delivered' });
    await shipmentService.transition(fixture.shop.id, first.id, { status: 'delivered' }, fixture.shopActor, audit(fixture.shopActor));
    expect(await ShipmentTrackingEventModel.countDocuments({ shipmentId: first._id, status: 'delivered' })).toBe(deliveryEvents);
    expect((await OrderModel.findById(fixture.order._id))?.status).toBe('shipped');
    await expect(orderService.adminTransition(fixture.shop.id, fixture.order.id, 'delivered', undefined, fixture.shopActor, audit(fixture.shopActor))).rejects.toMatchObject({ code: 'SHIPMENT_FULFILLMENT_INCOMPLETE' });
    for (const status of ['packed', 'dispatched', 'in_transit', 'delivered'] as const) await shipmentService.transition(fixture.shop.id, second.id, { status }, fixture.shopActor, audit(fixture.shopActor));
    expect((await OrderModel.findById(fixture.order._id))?.status).toBe('delivered');

    const rtoFixture = await orderFixture(1);
    const rto = await shipmentService.create(rtoFixture.shop.id, manualInput(rtoFixture.order, 1), rtoFixture.shopActor, audit(rtoFixture.shopActor));
    for (const status of ['packed', 'dispatched', 'delivery_failed', 'rto_initiated', 'rto_received'] as const) await shipmentService.transition(rtoFixture.shop.id, rto.id, { status }, rtoFixture.shopActor, audit(rtoFixture.shopActor));
    expect((await ShipmentModel.findById(rto._id))?.status).toBe('rto_received');
    expect((await OrderModel.findById(rtoFixture.order._id))?.paymentStatus).toBe('paid');
    expect((await InventoryItemModel.findOne({ productId: rtoFixture.product._id }))?.stockOnHand).toBe(9);
  });

  it('stores immutable deduplicated tracking, ignores out-of-order regression, and returns a customer-safe projection', async () => {
    const fixture = await orderFixture(1);
    const shipment = await shipmentService.create(fixture.shop.id, manualInput(fixture.order, 1), fixture.shopActor, audit(fixture.shopActor));
    for (const status of ['packed', 'dispatched'] as const) await shipmentService.transition(fixture.shop.id, shipment.id, { status }, fixture.shopActor, audit(fixture.shopActor));
    const newer = new Date(Date.now() + 60_000);
    const older = new Date(Date.now() - 60_000);
    const input = { status: 'in_transit' as const, occurredAt: newer, carrierEventReference: 'manual-event-1', location: 'Mumbai Hub', publicMessage: 'In transit' };
    expect((await shipmentService.addTracking(fixture.shop.id, shipment.id, input, fixture.shopActor, audit(fixture.shopActor))).applied).toBe(true);
    expect((await shipmentService.addTracking(fixture.shop.id, shipment.id, input, fixture.shopActor, audit(fixture.shopActor))).applied).toBe(false);
    expect((await shipmentService.addTracking(fixture.shop.id, shipment.id, { status: 'delivery_failed', occurredAt: older, carrierEventReference: 'older-event' }, fixture.shopActor, audit(fixture.shopActor))).applied).toBe(false);
    await shipmentService.addNote(fixture.shop.id, shipment.id, 'Internal courier escalation', fixture.shopActor, audit(fixture.shopActor));
    expect((await ShipmentModel.findById(shipment._id))?.status).toBe('in_transit');
    expect(await ShipmentTrackingEventModel.countDocuments({ shipmentId: shipment._id, carrierEventReference: 'manual-event-1' })).toBe(1);
    const projection = await shipmentService.customerTracking(fixture.shop.id, fixture.customer.id, shipment.id);
    expect(projection.events.some((event) => 'internalNote' in event)).toBe(false);
    expect(projection.events.some((event) => event.message === 'Internal courier escalation')).toBe(false);
  });

  it('supports the authorized store-pickup lifecycle', async () => {
    const fixture = await orderFixture(1, true, true);
    const pickup = await shipmentService.create(fixture.shop.id, {
      orderId: fixture.order.id, fulfillmentType: 'store_pickup', items: [{ orderLineId: String(fixture.order.lines[0]!._id), quantity: 1 }],
    }, fixture.shopActor, audit(fixture.shopActor));
    await shipmentService.transition(fixture.shop.id, pickup.id, { status: 'ready_for_pickup' }, fixture.shopActor, audit(fixture.shopActor));
    await shipmentService.transition(fixture.shop.id, pickup.id, { status: 'picked_up' }, fixture.shopActor, audit(fixture.shopActor));
    const completed = await ShipmentModel.findById(pickup._id);
    expect(completed?.pickupCompletedAt).toBeInstanceOf(Date);
    expect((await OrderModel.findById(fixture.order._id))?.status).toBe('delivered');
  });
});

describe('Phase 6 fulfillment security and Shiprocket boundary', () => {
  it('enforces HTTP authentication and cross-tenant isolation', async () => {
    const fixture = await orderFixture(1);
    const other = await ShopModel.create({ name: 'Other Fulfillment', slug: `other-fulfillment-${sequence}`, status: 'active' });
    const [owner, otherOwner] = await Promise.all([ownerToken(fixture.shop._id, fixture.shop.slug), ownerToken(other._id, other.slug)]);
    const endpoint = '/api/v1/tenant/admin/shipments';
    expect((await request(app).post(endpoint).set('host', `${fixture.shop.slug}.localhost`).send(manualInput(fixture.order, 1))).status).toBe(401);
    expect((await request(app).post(endpoint).set('host', `${other.slug}.localhost`).set('authorization', `Bearer ${owner}`).send(manualInput(fixture.order, 1))).status).toBe(403);
    expect((await request(app).post(endpoint).set('host', `${other.slug}.localhost`).set('authorization', `Bearer ${otherOwner}`).send(manualInput(fixture.order, 1))).status).toBe(404);
  });

  it('keeps Shiprocket disabled by default and validates provider mappings in mock mode', async () => {
    const fixture = await orderFixture(1);
    const shipment = await shipmentService.create(fixture.shop.id, {
      orderId: fixture.order.id, fulfillmentType: 'shiprocket', items: [{ orderLineId: String(fixture.order.lines[0]!._id), quantity: 1 }],
      package: { weightGrams: 500, lengthCm: 10, breadthCm: 10, heightCm: 10 },
    }, fixture.shopActor, audit(fixture.shopActor));
    await expect(shipmentService.carrierAction(fixture.shop.id, shipment.id, { action: 'check_serviceability' }, fixture.shopActor, audit(fixture.shopActor))).rejects.toMatchObject({ code: 'CARRIER_PROVIDER_DISABLED' });

    const mock = new MockShiprocketProvider();
    const service = createShipmentService(mock);
    await service.updateSettings(fixture.shop.id, { shiprocketEnabled: true, accountReference: 'test-account', pickupLocationName: 'Test Warehouse', pickupPincode: '400001' }, fixture.shopActor, audit(fixture.shopActor));
    expect(await service.carrierAction(fixture.shop.id, shipment.id, { action: 'check_serviceability' }, fixture.shopActor, audit(fixture.shopActor))).toMatchObject({ available: true });
    await service.carrierAction(fixture.shop.id, shipment.id, { action: 'create_provider_order' }, fixture.shopActor, audit(fixture.shopActor));
    await service.carrierAction(fixture.shop.id, shipment.id, { action: 'assign_awb' }, fixture.shopActor, audit(fixture.shopActor));
    await service.carrierAction(fixture.shop.id, shipment.id, { action: 'schedule_pickup' }, fixture.shopActor, audit(fixture.shopActor));
    const mapped = await ShipmentModel.findById(shipment._id);
    expect(mapped).toMatchObject({ carrierIdentifier: 'shiprocket', courierName: 'Mock Courier' });
    expect(mapped?.providerShipmentId).toMatch(/^mock-shipment-/);
    expect(mapped?.awbNumber).toMatch(/^MOCK-/);
    expect(mapped?.pickupReference).toMatch(/^mock-pickup-/);
    mock.tracking.set(mapped!.awbNumber!, [{ reference: 'reconcile-delivered', status: 'DELIVERED', statusId: 7, occurredAt: new Date(), message: 'Delivered' }]);
    await ShipmentModel.updateOne({ _id: shipment._id }, { $set: { nextReconciliationAt: new Date(0) } });
    expect((await processShipmentReconciliationBatch(100, mock)).shipments).toBe(1);
    expect((await ShipmentModel.findById(shipment._id))?.status).toBe('delivered');

    const invalidProvider: ShippingProvider = {
      ...mock, name: 'shiprocket', mode: 'mock',
      checkServiceability: mock.checkServiceability.bind(mock),
      createShipment: async () => ({ providerOrderId: '', providerShipmentId: '' }),
      assignAwb: mock.assignAwb.bind(mock), schedulePickup: mock.schedulePickup.bind(mock), track: mock.track.bind(mock),
    };
    const invalidFixture = await orderFixture(1);
    const invalidService = createShipmentService(invalidProvider);
    await invalidService.updateSettings(invalidFixture.shop.id, { shiprocketEnabled: true, accountReference: 'invalid', pickupLocationName: 'Warehouse', pickupPincode: '400001' }, invalidFixture.shopActor, audit(invalidFixture.shopActor));
    const invalidShipment = await invalidService.create(invalidFixture.shop.id, {
      orderId: invalidFixture.order.id, fulfillmentType: 'shiprocket', items: [{ orderLineId: String(invalidFixture.order.lines[0]!._id), quantity: 1 }], package: { weightGrams: 500, lengthCm: 10, breadthCm: 10, heightCm: 10 },
    }, invalidFixture.shopActor, audit(invalidFixture.shopActor));
    await expect(invalidService.carrierAction(invalidFixture.shop.id, invalidShipment.id, { action: 'create_provider_order' }, invalidFixture.shopActor, audit(invalidFixture.shopActor))).rejects.toMatchObject({ code: 'CARRIER_MAPPING_INVALID' });
  });

  it('rejects unauthenticated webhooks, deduplicates authenticated events, and maps only by AWB', async () => {
    const fixture = await orderFixture(1);
    const shipment = await shipmentService.create(fixture.shop.id, {
      orderId: fixture.order.id, fulfillmentType: 'shiprocket', items: [{ orderLineId: String(fixture.order.lines[0]!._id), quantity: 1 }],
      awbNumber: 'WEBHOOK-AWB-1', package: { weightGrams: 500, lengthCm: 10, breadthCm: 10, heightCm: 10 },
    }, fixture.shopActor, audit(fixture.shopActor));
    for (const status of ['packed', 'dispatched', 'in_transit'] as const) await shipmentService.transition(fixture.shop.id, shipment.id, { status }, fixture.shopActor, audit(fixture.shopActor));
    const payload = { awb: 'WEBHOOK-AWB-1', shipment_status: 'DELIVERED', shipment_status_id: 7, event_time: new Date().toISOString(), shopId: new Types.ObjectId().toString() };
    expect((await request(app).post('/api/v1/provider/shiprocket/webhook').send(payload)).status).toBe(401);
    const accepted = await request(app).post('/api/v1/provider/shiprocket/webhook').set('x-api-key', 'test-shiprocket-webhook-token').send(payload);
    expect(accepted.status).toBe(200);
    const duplicate = await request(app).post('/api/v1/provider/shiprocket/webhook').set('x-api-key', 'test-shiprocket-webhook-token').send(payload);
    expect(duplicate.body.data).toBe('duplicate');
    expect((await ShipmentModel.findById(shipment._id))?.status).toBe('delivered');
    expect((await OrderModel.findById(fixture.order._id))?.status).toBe('delivered');
    expect(await CarrierWebhookEventModel.countDocuments({ awbNumber: 'WEBHOOK-AWB-1' })).toBe(1);
  });
});
