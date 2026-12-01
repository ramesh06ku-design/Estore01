import type { RequestHandler } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { ShopModel } from './shop.model.js';

export const requireStorefrontOperational: RequestHandler = asyncHandler(async (req, _res, next) => {
  const shop = await ShopModel.findOne({ _id: req.tenant!.shopId, status: 'active' })
    .select('storefrontVisible maintenanceMode maintenanceMessage')
    .lean();
  if (!shop || shop.storefrontVisible === false) throw new AppError(404, 'Storefront not available', 'STOREFRONT_NOT_AVAILABLE');
  if (shop.maintenanceMode) throw new AppError(503, shop.maintenanceMessage || 'Storefront is under maintenance', 'STOREFRONT_MAINTENANCE');
  next();
});
