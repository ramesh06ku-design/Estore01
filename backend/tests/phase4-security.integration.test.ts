import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { app } from '../src/app.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { cartService } from '../src/modules/carts/cart.service.js';
import { InventoryItemModel } from '../src/modules/inventory/inventory.model.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin>, requestId = 'phase4-security') => ({ requestId, actor, shopId: actor.shopId });
const checkout = { deliveryAddress: { recipientName: 'Buyer', phone: '9876543210', line1: '1 Main Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' }, paymentMethod: 'direct_upi' as const };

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

describe('Phase 4 HTTP security', () => {
  it('enforces customer/admin RBAC, tenant ownership, validation, pagination, and immutable payment status', async () => {
    const [shopA, shopB] = await ShopModel.create([
      { name: 'Orders A', slug: 'orders-a', status: 'active' },
      { name: 'Orders B', slug: 'orders-b', status: 'active' },
    ]);
    const [ownerA, ownerB, customerA, customerB] = await Promise.all([
      ownerToken(shopA._id, shopA.slug), ownerToken(shopB._id, shopB.slug),
      customerAccount(shopA.slug, 'buyer-a@example.com'), customerAccount(shopB.slug, 'buyer-b@example.com'),
    ]);

    expect((await request(app).get('/api/v1/tenant/admin/orders').set('host', 'orders-a.localhost')).status).toBe(401);
    expect((await request(app).get('/api/v1/tenant/admin/orders').set('host', 'orders-a.localhost').set('authorization', `Bearer ${customerA.token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/tenant/admin/orders').set('host', 'orders-b.localhost').set('authorization', `Bearer ${ownerA}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/tenant/admin/orders?limit=101').set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`)).status).toBe(400);
    expect((await request(app).get('/api/v1/tenant/admin/catalog/inventory').set('host', 'orders-a.localhost')).status).toBe(401);
    expect((await request(app).get('/api/v1/tenant/admin/catalog/inventory').set('host', 'orders-a.localhost').set('authorization', `Bearer ${customerA.token}`)).status).toBe(403);
    expect((await request(app).get('/api/v1/tenant/admin/catalog/inventory').set('host', 'orders-b.localhost').set('authorization', `Bearer ${ownerA}`)).status).toBe(403);
    expect((await request(app).post('/api/v1/tenant/customer/cart/items').set('host', 'orders-a.localhost').set('authorization', `Bearer ${customerA.token}`).send({ productId: new Types.ObjectId().toString(), quantity: 0 })).status).toBe(400);
    expect((await request(app).post('/api/v1/tenant/customer/checkout/orders').set('host', 'orders-a.localhost').set('authorization', `Bearer ${customerA.token}`).send(checkout)).body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const actor = admin(shopA.id);
    const product = await catalogService.create(shopA.id, {
      name: 'Secure Product', slug: 'secure-product', categoryIds: [], productType: 'simple',
      basePricePaise: 2_000, sku: 'SECURE-PRODUCT', options: [], tags: [],
    }, actor, audit(actor));
    await InventoryItemModel.updateOne({ shopId: shopA._id, productId: product._id }, { $set: { stockOnHand: 2 } });
    await catalogService.transition(shopA.id, product.id, 'published', actor, audit(actor));
    await cartService.add(shopA.id, customerA.id, { productId: product.id, quantity: 1 });
    const customerPrincipal = { subject: customerA.id, role: 'customer' as const, shopId: shopA.id, sessionId: new Types.ObjectId().toString() };
    const order = await orderService.place(shopA.id, customerA.id, 'security-order-key', checkout, customerPrincipal, { requestId: 'security-order', actor: customerPrincipal, shopId: shopA.id });

    const inventoryList = await request(app).get('/api/v1/tenant/admin/catalog/inventory?search=Secure&stock=in_stock').set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`);
    expect(inventoryList.status).toBe(200);
    expect(inventoryList.body.data.items[0]).toMatchObject({ product: { name: 'Secure Product' }, availableStock: 1 });
    expect((await request(app).get('/api/v1/tenant/admin/catalog/inventory').set('host', 'orders-b.localhost').set('authorization', `Bearer ${ownerB}`)).body.data.items).toHaveLength(0);
    const searchedOrders = await request(app).get(`/api/v1/tenant/admin/orders?search=${encodeURIComponent(order.orderNumber.slice(0, 8))}`).set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`);
    expect(searchedOrders.status).toBe(200);
    expect(searchedOrders.body.data.items[0].orderNumber).toBe(order.orderNumber);

    const ownDetail = await request(app).get(`/api/v1/tenant/customer/orders/${order.id}`).set('host', 'orders-a.localhost').set('authorization', `Bearer ${customerA.token}`);
    expect(ownDetail.status).toBe(200);
    const foreignDetail = await request(app).get(`/api/v1/tenant/customer/orders/${order.id}`).set('host', 'orders-b.localhost').set('authorization', `Bearer ${customerB.token}`);
    expect(foreignDetail.status).toBe(404);

    const paymentManipulation = await request(app).patch(`/api/v1/tenant/admin/orders/${order.id}/status`).set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`).send({ paymentStatus: 'paid' });
    expect(paymentManipulation.status).toBe(400);
    expect(paymentManipulation.body.error.code).toBe('VALIDATION_ERROR');
    const invalidTransition = await request(app).patch(`/api/v1/tenant/admin/orders/${order.id}/status`).set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`).send({ status: 'processing' });
    expect(invalidTransition.status).toBe(409);
    expect(invalidTransition.body.error.code).toBe('INVALID_ORDER_TRANSITION');
    const cancellation = await request(app).patch(`/api/v1/tenant/admin/orders/${order.id}/status`).set('host', 'orders-a.localhost').set('authorization', `Bearer ${ownerA}`).send({ status: 'cancelled', note: 'Customer request' });
    expect(cancellation.status).toBe(200);
    expect(cancellation.body.data.status).toBe('cancelled');
    expect((await request(app).get('/api/v1/tenant/admin/orders').set('host', 'orders-b.localhost').set('authorization', `Bearer ${ownerB}`)).body.data.items).toHaveLength(0);
  });
});
