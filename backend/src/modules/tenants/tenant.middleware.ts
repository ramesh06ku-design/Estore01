import type { RequestHandler } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { env } from '../../config/env.js';
import { shopRepository } from '../shops/shop.repository.js';
import { parseShopSlug } from './tenant.service.js';

function tenantStatusError(status: string): AppError {
  switch (status) {
    case 'suspended': return new AppError(403, 'This shop is suspended', 'TENANT_SUSPENDED');
    case 'deletion_requested': return new AppError(403, 'This shop is pending deletion review', 'TENANT_DELETION_REQUESTED');
    case 'deleting':
    case 'deleted': return new AppError(410, 'This shop is no longer available', 'TENANT_GONE');
    default: return new AppError(403, 'This shop is not active', 'TENANT_NOT_ACTIVE');
  }
}

export const resolveTenant: RequestHandler = asyncHandler(async (req, _res, next) => {
  const slug = parseShopSlug(req.hostname, env.SHOP_BASE_DOMAIN);
  if (!slug) throw new AppError(404, 'Shop not found', 'TENANT_NOT_FOUND');

  const shop = await shopRepository.findBySlug(slug);
  if (!shop) throw new AppError(404, 'Shop not found', 'TENANT_NOT_FOUND');
  if (shop.status !== 'active' && shop.status !== 'suspended') throw tenantStatusError(shop.status);

  req.tenant = {
    shopId: shop._id.toString(),
    slug: shop.slug,
    name: shop.name,
    status: shop.status,
  };
  next();
});

export const requireTenantActive: RequestHandler = (req, _res, next) => {
  if (req.tenant?.status !== 'active') { next(tenantStatusError(req.tenant?.status ?? 'unknown')); return; }
  next();
};
