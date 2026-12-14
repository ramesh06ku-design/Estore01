import mongoose from 'mongoose';
import {
  queueBrandingMediaCleanup,
} from '../media/cleanup.service.js';
import { AppError } from '../../common/errors/app-error.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { MediaAssetModel } from '../media/media.model.js';
import { ShopPaymentSettingsModel } from '../payments/payment.model.js';
import { ShopShippingSettingsModel } from '../shipping/shipping.model.js';
import { ShopModel } from '../shops/shop.model.js';
import type { ShopSettingsInput } from './shop-settings.validation.js';

const safeFields = 'name slug description logoMediaId bannerMediaId contactEmail contactPhone supportEmail supportPhone businessAddress storefrontVisible maintenanceMode maintenanceMessage policies currency timezone checkoutPreferences createdAt updatedAt';
async function media(
  shopId: string,
  id?: string | null,
  resourceType?: 'shop_logo' | 'shop_banner'
) {
  if (!id) return null;

  const asset = await MediaAssetModel.findOne({
    _id: id,
    shopId,
    status: 'ready',
    ...(resourceType
      ? { resourceType, resourceId: shopId }
      : {}),
  })
    .select('_id deliveryUrl mimeType width height')
    .lean();

  if (!asset) {
    throw new AppError(
      409,
      'Media reference is not a valid ready asset owned by this shop',
      'SHOP_MEDIA_INVALID'
    );
  }

  return asset;
}
export const shopSettingsService = {
  async publicGet(shopId: string) {
  const shop = await ShopModel.findById(shopId)
    .select(
      'name slug description logoMediaId bannerMediaId contactEmail contactPhone supportEmail supportPhone policies'
    )
    .lean();

  if (!shop) {
    throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND');
  }

  const [logo, banner] = await Promise.all([
    media(
      shopId,
      shop.logoMediaId ? String(shop.logoMediaId) : null
    ),
    media(
      shopId,
      shop.bannerMediaId ? String(shop.bannerMediaId) : null
    ),
  ]);

  return {
    shop,
    media: { logo, banner },
  };
},
  async get(shopId: string) { const [shop, shipping, payment] = await Promise.all([ShopModel.findById(shopId).select(safeFields).lean(), ShopShippingSettingsModel.findOne({ shopId }).select('shippingEnabled defaultShippingChargePaise freeShippingThresholdPaise minimumOrderValuePaise storePickup configurationRevision').lean(), ShopPaymentSettingsModel.findOne({ shopId }).select('directUpiEnabled directUpiPayeeName cashfreeUpiEnabled razorpayEnabled').lean()]); if (!shop) throw new AppError(404, 'Shop not found', 'SHOP_NOT_FOUND'); const [logo, banner] = await Promise.all([media(shopId, shop.logoMediaId ? String(shop.logoMediaId) : null), media(shopId, shop.bannerMediaId ? String(shop.bannerMediaId) : null)]); return { shop, media: { logo, banner }, references: { shipping, payment } }; },
  async update(
  shopId: string,
  input: ShopSettingsInput,
  actor: AuthPrincipal,
  audit: AuditContext
) {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const previousShop = await ShopModel.findOne({
        _id: shopId,
        status: 'active',
      }).session(session);

      if (!previousShop) {
        throw new AppError(
          404,
          'Active shop not found',
          'SHOP_NOT_FOUND'
        );
      }

      const brandingFields = [
        ['logoMediaId', 'shop_logo'],
        ['bannerMediaId', 'shop_banner'],
      ] as const;

      for (const [field, resourceType] of brandingFields) {
        const newId = input[field];
        const oldId = previousShop[field]
          ? String(previousShop[field])
          : null;

        if (
          newId === undefined ||
          newId === null ||
          newId === oldId
        ) {
          continue;
        }

        const asset = await MediaAssetModel.findOneAndUpdate(
          {
            _id: newId,
            shopId,
            resourceType,
            resourceId: shopId,
            status: 'ready',
          },
          {
            $set: { updatedAt: new Date() },
          },
          {
            new: true,
            session,
          }
        );

        if (!asset) {
          throw new AppError(
            409,
            'Invalid shop branding image',
            'SHOP_MEDIA_INVALID'
          );
        }
      }

      const set: Record<string, unknown> = {};
      const unset: Record<string, 1> = {};

      for (const [key, value] of Object.entries(input)) {
        if (value === null) {
          unset[key] = 1;
        } else if (
          (key === 'policies' ||
            key === 'checkoutPreferences') &&
          value &&
          typeof value === 'object'
        ) {
          for (
            const [nestedKey, nestedValue]
            of Object.entries(value)
          ) {
            set[`${key}.${nestedKey}`] = nestedValue;
          }
        } else {
          set[key] = value;
        }
      }

      const shop = await ShopModel.findOneAndUpdate(
        {
          _id: shopId,
          status: 'active',
        },
        {
          ...(Object.keys(set).length
            ? { $set: set }
            : {}),
          ...(Object.keys(unset).length
            ? { $unset: unset }
            : {}),
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!shop) {
        throw new AppError(
          404,
          'Active shop not found',
          'SHOP_NOT_FOUND'
        );
      }

      for (const [field, resourceType] of brandingFields) {
        const oldId = previousShop[field]
          ? String(previousShop[field])
          : null;

        const currentId = shop[field]
          ? String(shop[field])
          : null;

        if (oldId && oldId !== currentId) {
          await queueBrandingMediaCleanup(
            shopId,
            oldId,
            resourceType,
            session
          );
        }
      }

      await recordAuditEvent({
        ...audit,
        actor,
        shopId,
        action: 'shop.settings_updated',
        targetType: 'shop',
        targetId: shopId,
        metadata: {
          fields: Object.keys(input).sort().join(','),
        },
      }, session);
    });

    return this.get(shopId);
  } finally {
    await session.endSession();
  }
},
};
