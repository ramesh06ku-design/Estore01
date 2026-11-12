import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireRole, requireTenantRole } from '../auth/auth.middleware.js';
import { createShop, getCurrentShop, getShopBySlug, listShops, transitionShop } from './shop.controller.js';

export const platformShopRouter = Router();
platformShopRouter.use(authenticate, requireRole('super_admin'));
platformShopRouter.post('/', asyncHandler(createShop));
platformShopRouter.get('/', asyncHandler(listShops));
platformShopRouter.post('/:shopId/approve', asyncHandler(transitionShop('approve', false)));
platformShopRouter.post('/:shopId/reject', asyncHandler(transitionShop('reject', true)));
platformShopRouter.post('/:shopId/suspend', asyncHandler(transitionShop('suspend', true)));
platformShopRouter.post('/:shopId/reactivate', asyncHandler(transitionShop('reactivate', false)));
platformShopRouter.get('/:identifier', asyncHandler(getShopBySlug));

export const tenantShopRouter = Router();
tenantShopRouter.get('/', asyncHandler(getCurrentShop));
tenantShopRouter.get('/admin', authenticate, requireTenantRole('shop_owner', 'shop_admin'), asyncHandler(getCurrentShop));
