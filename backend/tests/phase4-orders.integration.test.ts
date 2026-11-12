import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { cartService } from '../src/modules/carts/cart.service.js';
import { InventoryItemModel, InventoryMovementModel } from '../src/modules/inventory/inventory.model.js';
import { IdempotencyRecordModel, OrderModel, OrderReservationModel } from '../src/modules/orders/order.model.js';
import { finalizeOrderReservations, orderService, releaseExpiredReservations } from '../src/modules/orders/order.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const customer = (shopId: string, subject = new Types.ObjectId().toString()) => ({ subject, role: 'customer' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof customer> | ReturnType<typeof admin>, requestId = 'phase4-orders') => ({ requestId, actor, shopId: actor.shopId });
const checkout = { deliveryAddress: { recipientName: 'Buyer', phone: '9876543210', line1: '1 Main Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', countryCode: 'IN' }, paymentMethod: 'razorpay' as const };

async function stockedProduct(slug: string, stock: number, price = 1_000) {
  const shop = await ShopModel.create({ name: `${slug} Shop`, slug, status: 'active' });
  const actor = admin(shop.id);
  const product = await catalogService.create(shop.id, { name: slug, slug, categoryIds: [], productType: 'simple', basePricePaise: price, sku: `${slug}-SKU`, options: [], tags: [] }, actor, audit(actor));
  await InventoryItemModel.updateOne({ shopId: shop._id, productId: product._id }, { $set: { stockOnHand: stock } });
  await catalogService.transition(shop.id, product.id, 'published', actor, audit(actor));
  return { shop, product };
}

describe('Phase 4 checkout and orders', () => {
  it('creates immutable server-priced snapshots and enforces idempotency and ownership', async () => {
    const { shop, product } = await stockedProduct('order-snapshot', 10, 1_250);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 2 });
    const first = await orderService.place(shop.id, buyer.subject, 'snapshot-key-0001', checkout, buyer, audit(buyer));
    expect(first.subtotalPaise).toBe(2_500);
    expect(first.totalPaise).toBe(2_500);
    expect(first.lines[0]!.name).toBe('order-snapshot');
    expect(first.lines[0]!.unitPricePaise).toBe(1_250);
    await ProductModelUpdate(product.id, 9_999);
    const repeated = await orderService.place(shop.id, buyer.subject, 'snapshot-key-0001', checkout, buyer, audit(buyer));
    expect(repeated.id).toBe(first.id);
    expect(repeated.lines[0]!.unitPricePaise).toBe(1_250);
    await expect(orderService.place(shop.id, buyer.subject, 'snapshot-key-0001', { ...checkout, paymentMethod: 'direct_upi' }, buyer, audit(buyer))).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_CONFLICT' });
    await expect(orderService.customerDetail(shop.id, new Types.ObjectId().toString(), first.id)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
  });

  it('allows only one concurrent checkout to reserve the final stock unit', async () => {
    const { shop, product } = await stockedProduct('final-unit', 1);
    const buyers = [customer(shop.id), customer(shop.id)];
    await Promise.all(buyers.map((buyer) => cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 1 })));
    const results = await Promise.allSettled(buyers.map((buyer, index) => orderService.place(shop.id, buyer.subject, `final-unit-key-${index}`, checkout, buyer, audit(buyer))));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const item = await InventoryItemModel.findOne({ shopId: shop._id, productId: product._id });
    expect(item?.stockOnHand).toBe(1);
    expect(item?.reservedStock).toBe(1);
    expect(await OrderModel.countDocuments({ shopId: shop._id })).toBe(1);
  });

  it('collapses concurrent checkout retries with the same idempotency key into one order', async () => {
    const { shop, product } = await stockedProduct('same-key', 2);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 1 });
    const results = await Promise.all([
      orderService.place(shop.id, buyer.subject, 'concurrent-same-key', checkout, buyer, audit(buyer, 'same-key-a')),
      orderService.place(shop.id, buyer.subject, 'concurrent-same-key', checkout, buyer, audit(buyer, 'same-key-b')),
    ]);
    expect(results[0].id).toBe(results[1].id);
    expect(await OrderModel.countDocuments({ shopId: shop._id })).toBe(1);
    expect(await OrderReservationModel.countDocuments({ shopId: shop._id, status: 'active' })).toBe(1);
  });

  it('expires and releases reservations idempotently', async () => {
    const { shop, product } = await stockedProduct('expiry-order', 2);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 1 });
    const order = await orderService.place(shop.id, buyer.subject, 'expiry-key-0001', checkout, buyer, audit(buyer));
    await OrderReservationModel.updateMany({ orderId: order._id }, { $set: { expiresAt: new Date(0) } });
    expect(await releaseExpiredReservations()).toBe(1);
    expect(await releaseExpiredReservations()).toBe(0);
    expect((await InventoryItemModel.findOne({ productId: product._id }))?.reservedStock).toBe(0);
    expect((await OrderModel.findById(order._id))?.status).toBe('expired');
  });

  it('finalizes reservations once and restores finalized stock on cancellation', async () => {
    const { shop, product } = await stockedProduct('finalize-order', 3);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 2 });
    const order = await orderService.place(shop.id, buyer.subject, 'finalize-key-0001', checkout, buyer, audit(buyer));
    await finalizeOrderReservations(shop.id, order.id, audit(buyer));
    await finalizeOrderReservations(shop.id, order.id, audit(buyer));
    const item = await InventoryItemModel.findOne({ productId: product._id });
    expect(item?.stockOnHand).toBe(1);
    expect(item?.reservedStock).toBe(0);
    expect(await InventoryMovementModel.countDocuments({ inventoryItemId: item?._id, reason: 'sale' })).toBe(1);
    expect((await OrderReservationModel.findOne({ orderId: order._id }))?.status).toBe('finalized');
    expect((await OrderModel.findById(order._id))?.paymentStatus).toBe('paid');
    const shopActor = admin(shop.id);
    await orderService.adminTransition(shop.id, order.id, 'cancelled', 'Refund handled outside Phase 4', shopActor, audit(shopActor));
    const restored = await InventoryItemModel.findOne({ productId: product._id });
    expect(restored?.stockOnHand).toBe(3);
    expect(restored?.reservedStock).toBe(0);
    expect(await InventoryMovementModel.countDocuments({ inventoryItemId: restored?._id, reason: 'return' })).toBe(1);
    expect((await OrderReservationModel.findOne({ orderId: order._id }))?.status).toBe('released');
  });

  it('cancels safely without double release and rejects invalid transitions', async () => {
    const { shop, product } = await stockedProduct('cancel-order', 4);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 2 });
    const order = await orderService.place(shop.id, buyer.subject, 'cancel-key-0001', checkout, buyer, audit(buyer));
    await expect(orderService.adminTransition(shop.id, order.id, 'processing', undefined, admin(shop.id), audit(admin(shop.id)))).rejects.toMatchObject({ code: 'INVALID_ORDER_TRANSITION' });
    await orderService.customerCancel(shop.id, buyer.subject, order.id, buyer, audit(buyer));
    await expect(orderService.customerCancel(shop.id, buyer.subject, order.id, buyer, audit(buyer))).rejects.toMatchObject({ code: 'INVALID_ORDER_TRANSITION' });
    expect((await InventoryItemModel.findOne({ productId: product._id }))?.reservedStock).toBe(0);
  });

  it('rolls back all reservations and idempotency data when a later cart line is unavailable', async () => {
    const { shop, product: available } = await stockedProduct('rollback-order', 2);
    const actor = admin(shop.id);
    const unavailable = await catalogService.create(shop.id, { name: 'Unavailable', slug: 'unavailable-line', categoryIds: [], productType: 'simple', basePricePaise: 500, sku: 'UNAVAILABLE-LINE', options: [], tags: [] }, actor, audit(actor));
    await catalogService.transition(shop.id, unavailable.id, 'published', actor, audit(actor));
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: available.id, quantity: 1 });
    await cartService.add(shop.id, buyer.subject, { productId: unavailable.id, quantity: 1 });
    await expect(orderService.place(shop.id, buyer.subject, 'rollback-key-0001', checkout, buyer, audit(buyer))).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect((await InventoryItemModel.findOne({ productId: available._id }))?.reservedStock).toBe(0);
    expect(await OrderModel.countDocuments({ shopId: shop._id })).toBe(0);
    expect(await OrderReservationModel.countDocuments({ shopId: shop._id })).toBe(0);
    expect(await IdempotencyRecordModel.countDocuments({ shopId: shop._id })).toBe(0);
    expect((await cartService.get(shop.id, buyer.subject)).lines).toHaveLength(2);
  });

  it('resolves expiry and finalization races without releasing finalized stock twice', async () => {
    const { shop, product } = await stockedProduct('reservation-race', 1);
    const buyer = customer(shop.id);
    await cartService.add(shop.id, buyer.subject, { productId: product.id, quantity: 1 });
    const order = await orderService.place(shop.id, buyer.subject, 'race-key-0001', checkout, buyer, audit(buyer));
    await OrderReservationModel.updateMany({ orderId: order._id }, { $set: { expiresAt: new Date(0) } });
    await Promise.allSettled([finalizeOrderReservations(shop.id, order.id, audit(buyer)), releaseExpiredReservations()]);
    const reservation = await OrderReservationModel.findOne({ orderId: order._id });
    const item = await InventoryItemModel.findOne({ productId: product._id });
    expect(['finalized', 'released']).toContain(reservation?.status);
    expect(item?.reservedStock).toBe(0);
    expect(item?.stockOnHand).toBe(reservation?.status === 'finalized' ? 0 : 1);
  });
});

async function ProductModelUpdate(productId: string, price: number): Promise<void> {
  const { ProductModel } = await import('../src/modules/products/product.model.js');
  await ProductModel.updateOne({ _id: productId }, { $set: { basePricePaise: price } });
}
