import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { AuditEventModel } from '../src/modules/audit/audit.model.js';
import { InventoryItemModel } from '../src/modules/inventory/inventory.model.js';
import { PlanModel, ShopUsageModel } from '../src/modules/plans/plan.model.js';
import { catalogService } from '../src/modules/products/catalog.service.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { SkuClaimModel } from '../src/modules/products/sku-claim.model.js';
import { ShopModel } from '../src/modules/shops/shop.model.js';

const actor = (shopId: string) => ({
  subject: new Types.ObjectId().toString(),
  role: 'shop_admin' as const,
  shopId,
  sessionId: new Types.ObjectId().toString(),
});

const audit = (principal: ReturnType<typeof actor>, requestId: string) => ({
  requestId,
  actor: principal,
  shopId: principal.shopId,
});

const product = (slug: string, sku: string) => ({
  name: slug,
  slug,
  categoryIds: [],
  productType: 'simple' as const,
  basePricePaise: 1_000,
  sku,
  options: [],
  tags: [],
});

describe('Phase 3 final completion scenarios', () => {
  it('preserves existing publications after a plan downgrade and enforces the lower quota', async () => {
    await PlanModel.create([
      {
        code: 'free',
        name: 'Free',
        monthlyPricePaise: 0,
        limits: { publishedProducts: 1, imagesPerProduct: 3, variantsPerProduct: 10 },
        features: {},
        active: true,
      },
      {
        code: 'premium',
        name: 'Premium',
        monthlyPricePaise: 99_900,
        limits: { publishedProducts: 3, imagesPerProduct: 5, variantsPerProduct: 100 },
        features: {},
        active: true,
      },
    ]);

    const [downgradedShop, independentShop] = await ShopModel.create([
      { name: 'Downgraded Shop', slug: 'quota-downgraded', status: 'active', planCode: 'premium' },
      { name: 'Independent Shop', slug: 'quota-independent', status: 'active', planCode: 'free' },
    ]);
    const downgradedActor = actor(downgradedShop.id);
    const independentActor = actor(independentShop.id);

    const existing = await Promise.all([
      catalogService.create(downgradedShop.id, product('existing-one', 'DOWN-1'), downgradedActor, audit(downgradedActor, 'create-1')),
      catalogService.create(downgradedShop.id, product('existing-two', 'DOWN-2'), downgradedActor, audit(downgradedActor, 'create-2')),
      catalogService.create(downgradedShop.id, product('existing-three', 'DOWN-3'), downgradedActor, audit(downgradedActor, 'create-3')),
    ]);
    for (const [index, existingProduct] of existing.entries()) {
      await catalogService.transition(
        downgradedShop.id,
        existingProduct.id,
        'published',
        downgradedActor,
        audit(downgradedActor, `publish-${index}`),
      );
    }

    await ShopModel.updateOne({ _id: downgradedShop._id }, { $set: { planCode: 'free' } });
    expect(await ProductModel.countDocuments({ shopId: downgradedShop._id })).toBe(3);
    expect(await ProductModel.countDocuments({ shopId: downgradedShop._id, status: 'published' })).toBe(3);
    expect((await ShopUsageModel.findOne({ shopId: downgradedShop._id }))?.publishedProducts).toBe(3);

    const next = await catalogService.create(
      downgradedShop.id,
      product('next-product', 'DOWN-4'),
      downgradedActor,
      audit(downgradedActor, 'create-next'),
    );
    await expect(
      catalogService.transition(downgradedShop.id, next.id, 'published', downgradedActor, audit(downgradedActor, 'blocked-at-three')),
    ).rejects.toMatchObject({ code: 'PRODUCT_QUOTA_EXCEEDED' });

    await catalogService.transition(downgradedShop.id, existing[0]!.id, 'unpublished', downgradedActor, audit(downgradedActor, 'unpublish-1'));
    expect((await ShopUsageModel.findOne({ shopId: downgradedShop._id }))?.publishedProducts).toBe(2);
    await expect(
      catalogService.transition(downgradedShop.id, next.id, 'published', downgradedActor, audit(downgradedActor, 'blocked-at-two')),
    ).rejects.toMatchObject({ code: 'PRODUCT_QUOTA_EXCEEDED' });

    await catalogService.transition(downgradedShop.id, existing[1]!.id, 'unpublished', downgradedActor, audit(downgradedActor, 'unpublish-2'));
    expect((await ShopUsageModel.findOne({ shopId: downgradedShop._id }))?.publishedProducts).toBe(1);
    await expect(
      catalogService.transition(downgradedShop.id, next.id, 'published', downgradedActor, audit(downgradedActor, 'blocked-at-limit')),
    ).rejects.toMatchObject({ code: 'PRODUCT_QUOTA_EXCEEDED' });

    await catalogService.transition(downgradedShop.id, existing[2]!.id, 'unpublished', downgradedActor, audit(downgradedActor, 'unpublish-3'));
    expect((await ShopUsageModel.findOne({ shopId: downgradedShop._id }))?.publishedProducts).toBe(0);
    await expect(
      catalogService.transition(downgradedShop.id, next.id, 'published', downgradedActor, audit(downgradedActor, 'publish-after-release')),
    ).resolves.toMatchObject({ status: 'published' });
    expect((await ShopUsageModel.findOne({ shopId: downgradedShop._id }))?.publishedProducts).toBe(1);

    const independentProduct = await catalogService.create(
      independentShop.id,
      product('independent-product', 'INDEPENDENT-1'),
      independentActor,
      audit(independentActor, 'independent-create'),
    );
    await expect(
      catalogService.transition(independentShop.id, independentProduct.id, 'published', independentActor, audit(independentActor, 'independent-publish')),
    ).resolves.toMatchObject({ status: 'published' });
    expect((await ShopUsageModel.findOne({ shopId: independentShop._id }))?.publishedProducts).toBe(1);
  });

  it('rolls back product creation when the SKU claim fails after the first database mutation', async () => {
    const shop = await ShopModel.create({ name: 'Rollback Shop', slug: 'transaction-rollback', status: 'active' });
    const principal = actor(shop.id);
    await catalogService.create(shop.id, product('sku-owner', 'ROLLBACK-SKU'), principal, audit(principal, 'seed-product'));

    await expect(
      catalogService.create(shop.id, product('must-rollback', 'ROLLBACK-SKU'), principal, audit(principal, 'forced-rollback')),
    ).rejects.toMatchObject({ code: 'SKU_CONFLICT' });

    expect(await ProductModel.countDocuments({ shopId: shop._id, slug: 'must-rollback' })).toBe(0);
    expect(await SkuClaimModel.countDocuments({ shopId: shop._id, sku: 'ROLLBACK-SKU' })).toBe(1);
    expect(await InventoryItemModel.countDocuments({ shopId: shop._id })).toBe(1);
    expect(await AuditEventModel.countDocuments({ shopId: shop._id, requestId: 'forced-rollback' })).toBe(0);

    const valid = await catalogService.create(
      shop.id,
      product('valid-after-rollback', 'VALID-AFTER-ROLLBACK'),
      principal,
      audit(principal, 'valid-after-rollback'),
    );
    expect(valid.slug).toBe('valid-after-rollback');
    expect(await ProductModel.countDocuments({ shopId: shop._id })).toBe(2);
    expect(await SkuClaimModel.countDocuments({ shopId: shop._id })).toBe(2);
    expect(await InventoryItemModel.countDocuments({ shopId: shop._id })).toBe(2);
    expect(await AuditEventModel.countDocuments({ shopId: shop._id, requestId: 'valid-after-rollback' })).toBe(1);
  });
});
