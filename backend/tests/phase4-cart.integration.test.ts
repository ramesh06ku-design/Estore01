import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { cartService } from '../src/modules/carts/cart.service.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const admin = (shopId: string) => ({ subject: new Types.ObjectId().toString(), role: 'shop_admin' as const, shopId, sessionId: new Types.ObjectId().toString() });
const audit = (actor: ReturnType<typeof admin>) => ({ requestId: 'phase4-cart', actor, shopId: actor.shopId });
const input = (slug: string, type: 'simple' | 'variable' = 'simple') => ({
  name: slug, slug, categoryIds: [], productType: type, basePricePaise: 1_000, sku: `${slug}-SKU`,
  options: type === 'variable' ? [{ name: 'Size', values: ['S', 'M'] }] : [], tags: [],
});

describe('Phase 4 customer cart', () => {
  it('adds, deduplicates, reprices, updates, removes, and clears cart lines', async () => {
    const shop = await ShopModel.create({ name: 'Cart Shop', slug: 'cart-shop', status: 'active' });
    const actor = admin(shop.id);
    const product = await catalogService.create(shop.id, input('cart-product'), actor, audit(actor));
    await catalogService.transition(shop.id, product.id, 'published', actor, audit(actor));
    const customerId = new Types.ObjectId().toString();

    let cart = await cartService.add(shop.id, customerId, { productId: product.id, quantity: 1 });
    cart = await cartService.add(shop.id, customerId, { productId: product.id, quantity: 2 });
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]!.quantity).toBe(3);
    expect(cart.subtotalPaise).toBe(3_000);

    await ProductModel.updateOne({ _id: product._id }, { $set: { basePricePaise: 1_250 } });
    cart = await cartService.get(shop.id, customerId);
    expect(cart.lines[0]!.unitPricePaise).toBe(1_250);
    expect(cart.subtotalPaise).toBe(3_750);

    cart = await cartService.update(shop.id, customerId, cart.lines[0]!.id, 2);
    expect(cart.subtotalPaise).toBe(2_500);
    cart = await cartService.remove(shop.id, customerId, cart.lines[0]!.id);
    expect(cart.lines).toHaveLength(0);
    await cartService.add(shop.id, customerId, { productId: product.id, quantity: 1 });
    await cartService.clear(shop.id, customerId);
    expect((await cartService.get(shop.id, customerId)).lines).toHaveLength(0);
  });

  it('rejects cross-shop, unpublished, and invalid variant references', async () => {
    const [shopA, shopB] = await ShopModel.create([
      { name: 'Cart A', slug: 'cart-a', status: 'active' }, { name: 'Cart B', slug: 'cart-b', status: 'active' },
    ]);
    const actorA = admin(shopA.id);
    const draft = await catalogService.create(shopA.id, input('draft-product'), actorA, audit(actorA));
    await expect(cartService.add(shopA.id, new Types.ObjectId().toString(), { productId: draft.id, quantity: 1 })).rejects.toMatchObject({ code: 'PRODUCT_NOT_AVAILABLE' });
    await catalogService.transition(shopA.id, draft.id, 'published', actorA, audit(actorA));
    await expect(cartService.add(shopB.id, new Types.ObjectId().toString(), { productId: draft.id, quantity: 1 })).rejects.toMatchObject({ code: 'PRODUCT_NOT_AVAILABLE' });

    const variable = await catalogService.create(shopA.id, input('variable-product', 'variable'), actorA, audit(actorA));
    await catalogService.transition(shopA.id, variable.id, 'published', actorA, audit(actorA));
    await expect(cartService.add(shopA.id, new Types.ObjectId().toString(), { productId: variable.id, quantity: 1 })).rejects.toMatchObject({ code: 'VARIANT_REQUIRED' });
    await expect(cartService.add(shopA.id, new Types.ObjectId().toString(), { productId: variable.id, variantId: new Types.ObjectId().toString(), quantity: 1 })).rejects.toMatchObject({ code: 'VARIANT_NOT_AVAILABLE' });
  });
});
