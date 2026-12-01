import request from 'supertest';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { createAuthSession } from '../src/modules/auth/session.service.js';
import { ShopMemberModel } from '../src/modules/auth/shop-member.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { MediaAssetModel } from '../src/modules/media/media.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { PaymentAttemptModel, PaymentTransactionModel } from '../src/modules/payments/payment.model.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { RefundTransactionModel } from '../src/modules/refunds/refund.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

let sequence = 0;
const address = { recipientName: 'Audit Buyer', phone: '9876543210', line1: '9 Audit Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' };

async function fixture() {
  sequence += 1;
  const shop = await ShopModel.create({ name: `Final Audit ${sequence}`, slug: `final-audit-${sequence}`, status: 'active', planCode: 'free' });
  const customer = await CustomerModel.create({ shopId: shop._id, emailNormalized: `final-${sequence}@example.com`, passwordHash: 'unused', displayName: 'Audit Buyer' });
  return { shop, customer };
}
async function ownerToken(shopId: Types.ObjectId, slug: string) {
  await ShopMemberModel.create({ shopId, emailNormalized: `owner@${slug}.test`, passwordHash: await hashPassword('StrongPassword123!'), displayName: 'Owner', role: 'shop_owner' });
  const response = await request(app).post('/api/v1/tenant/auth/shop-admin/login').set('host', `${slug}.localhost`).send({ email: `owner@${slug}.test`, password: 'StrongPassword123!' });
  return String(response.body.data.accessToken);
}
async function customerToken(shopId: Types.ObjectId, customerId: Types.ObjectId) {
  return (await createAuthSession({ domain: 'customer', subjectId: customerId.toString(), shopId: shopId.toString(), role: 'customer' })).accessToken;
}
async function orderFor(shopId: Types.ObjectId, customerId: Types.ObjectId, productId: Types.ObjectId, amount: number) {
  return OrderModel.create({ shopId, customerId, orderNumber: `FINAL-${new Types.ObjectId()}`, status: 'delivered', paymentStatus: 'paid', fulfillmentStatus: 'delivered', paymentMethod: 'cashfree_upi', deliveryAddress: address, lines: [{ productId, inventoryItemId: new Types.ObjectId(), name: `Product ${amount}`, sku: `SKU-${amount}`, quantity: 1, unitPricePaise: amount, lineTotalPaise: amount }], subtotalPaise: amount, shippingPaise: 0, discountPaise: 0, taxPaise: 0, totalPaise: amount, reservationExpiresAt: new Date(Date.now() + 60_000) });
}

describe('Phase 7 final Shop Admin audit regressions', () => {
  it('enforces maintenance mode at every new ordering boundary while preserving authenticated history access', async () => {
    const { shop, customer } = await fixture(); const token = await customerToken(shop._id, customer._id); await ShopModel.updateOne({ _id: shop._id }, { $set: { maintenanceMode: true, maintenanceMessage: 'Planned maintenance' } });
    const host = `${shop.slug}.localhost`; const auth = { authorization: `Bearer ${token}` };
    const blocked = await Promise.all([
      request(app).post('/api/v1/tenant/auth/customers/register').set('host', host).send({ email: 'new@example.com', password: 'StrongPassword123!', displayName: 'New' }),
      request(app).post('/api/v1/tenant/customer/cart/items').set('host', host).set(auth).send({ productId: new Types.ObjectId().toString(), quantity: 1 }),
      request(app).post('/api/v1/tenant/customer/checkout/orders').set('host', host).set(auth).set('idempotency-key', 'maintenance-checkout').send({ deliveryAddress: address }),
      request(app).post(`/api/v1/tenant/customer/orders/${new Types.ObjectId()}/payments`).set('host', host).set(auth).set('idempotency-key', 'maintenance-payment').send({ method: 'cashfree_upi' }),
      request(app).post('/api/v1/tenant/customer/shipping/quote').set('host', host).set(auth).send({ postalCode: '400001' }),
    ]);
    for (const response of blocked) { expect(response.status).toBe(503); expect(response.body.error.code).toBe('STOREFRONT_MAINTENANCE'); }
    const history = await request(app).get('/api/v1/tenant/customer/orders').set('host', host).set(auth);
    expect(history.status).toBe(200);
  });

  it('audits tenant-scoped product updates', async () => {
    const { shop } = await fixture(); const token = await ownerToken(shop._id, shop.slug); const product = await ProductModel.create({ shopId: shop._id, name: 'Before', slug: `before-${sequence}`, status: 'draft', basePricePaise: 1000 });
    const response = await request(app).patch(`/api/v1/tenant/admin/catalog/products/${product.id}`).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${token}`).send({ name: 'After' });
    expect(response.status).toBe(200); expect(response.body.data.name).toBe('After');
    expect(await AuditEventModel.countDocuments({ shopId: shop._id, action: 'product.updated', targetId: product._id })).toBe(1);
  });

  it('merges partial nested settings and prevents deletion of referenced branding media', async () => {
    const { shop } = await fixture(); const token = await ownerToken(shop._id, shop.slug); const media = await MediaAssetModel.create({ shopId: shop._id, resourceType: 'category', resourceId: new Types.ObjectId(), provider: 'development', providerPublicId: `branding-${sequence}`, status: 'ready', deliveryUrl: 'https://example.test/brand.png' });
    await ShopModel.updateOne({ _id: shop._id }, { $set: { logoMediaId: media._id, policies: { privacy: 'Old privacy', terms: 'Keep terms' }, checkoutPreferences: { orderNotesEnabled: false, customerSupportMessage: 'Keep support' } } });
    const settings = await request(app).patch('/api/v1/tenant/admin/settings').set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${token}`).send({ policies: { privacy: 'New privacy' }, checkoutPreferences: { orderNotesEnabled: true } });
    expect(settings.status).toBe(200); expect(settings.body.data.shop.policies).toMatchObject({ privacy: 'New privacy', terms: 'Keep terms' }); expect(settings.body.data.shop.checkoutPreferences).toMatchObject({ orderNotesEnabled: true, customerSupportMessage: 'Keep support' });
    const removal = await request(app).delete(`/api/v1/tenant/admin/catalog/media/${media.id}`).set('host', `${shop.slug}.localhost`).set('authorization', `Bearer ${token}`);
    expect(removal.status).toBe(409); expect(removal.body.error.code).toBe('MEDIA_IN_USE'); expect((await MediaAssetModel.findById(media._id).lean())?.status).toBe('ready');
  });

  it('paginates product performance explicitly and keeps dashboard/report financial definitions aligned', async () => {
    const { shop, customer } = await fixture(); const token = await ownerToken(shop._id, shop.slug); const first = await orderFor(shop._id, customer._id, new Types.ObjectId(), 1000); await orderFor(shop._id, customer._id, new Types.ObjectId(), 2000);
    const attempt = await PaymentAttemptModel.create({ shopId: shop._id, customerId: customer._id, orderId: first._id, method: 'cashfree_upi', provider: 'cashfree', status: 'succeeded', amountPaise: 1000, currency: 'INR', idempotencyKey: `final-payment-${sequence}` });
    await PaymentTransactionModel.create([{ shopId: shop._id, orderId: first._id, attemptId: attempt._id, provider: 'cashfree', providerTransactionId: `final-payment-a-${sequence}`, type: 'payment_success', amountPaise: 1000, currency: 'INR', evidenceHash: 'first', occurredAt: new Date() }, { shopId: shop._id, orderId: first._id, attemptId: attempt._id, provider: 'cashfree', providerTransactionId: `final-payment-b-${sequence}`, type: 'payment_success', amountPaise: 1000, currency: 'INR', evidenceHash: 'duplicate', occurredAt: new Date() }]);
    await RefundTransactionModel.create({ shopId: shop._id, orderId: first._id, refundRequestId: new Types.ObjectId(), provider: 'cashfree', providerTransactionId: `final-refund-${sequence}`, type: 'provider_succeeded', amountPaise: 200, currency: 'INR', evidenceHash: 'refund', occurredAt: new Date() });
    const host = `${shop.slug}.localhost`; const auth = { authorization: `Bearer ${token}` };
    const [pageOne, pageTwo, overview, sales] = await Promise.all([request(app).get('/api/v1/tenant/admin/reports/products?limit=1&offset=0&sort=revenue_desc').set('host', host).set(auth), request(app).get('/api/v1/tenant/admin/reports/products?limit=1&offset=1&sort=revenue_desc').set('host', host).set(auth), request(app).get('/api/v1/tenant/admin/dashboard/overview').set('host', host).set(auth), request(app).get('/api/v1/tenant/admin/reports/sales').set('host', host).set(auth)]);
    expect(pageOne.status).toBe(200); expect(pageOne.body.data.nextOffset).toBe(1); expect(pageOne.body.data.items[0].grossSalesPaise).toBe(2000); expect(pageTwo.body.data.items[0].grossSalesPaise).toBe(1000);
    expect(overview.body.data.financials).toEqual({ verifiedCollectedPaise: 1000, successfulRefundsPaise: 200, netCollectedPaise: 800 }); expect(sales.body.data.summary).toMatchObject({ verifiedCollectedPaise: 1000, successfulRefundsPaise: 200, netCollectedPaise: 800 });
    expect((await request(app).get('/api/v1/tenant/admin/reports/products?cursor=507f1f77bcf86cd799439011').set('host', host).set(auth)).status).toBe(400);
  });
});
