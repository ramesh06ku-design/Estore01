import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireRole, requireTenantRole } from '../auth/auth.middleware.js';
import { createShop, getCurrentShop, getShopBySlug, listShops, transitionShop } from './shop.controller.js';
import { platformAdminService } from '../platform-admin/platform-admin.service.js';
import { platformAudit } from '../platform-admin/platform-admin.routes.js';
import { platformMemberPasswordSchema, platformMemberStatusSchema, platformPageSchema, platformShopIdSchema, platformShopStatusSchema, platformTrendSchema } from '../platform-admin/platform-admin.validation.js';
import { requireTenantActive } from '../tenants/tenant.middleware.js';
import { requireGlobalStorefrontOperational, requireShopRegistrationEnabled } from '../platform-operations/platform-operations.middleware.js';

export const platformShopRouter = Router();
platformShopRouter.use(authenticate, requireRole('super_admin'));
platformShopRouter.post('/', requireShopRegistrationEnabled, asyncHandler(createShop));
platformShopRouter.get('/', asyncHandler(listShops));
platformShopRouter.post('/:shopId/approve', asyncHandler(transitionShop('approve', false)));
platformShopRouter.post('/:shopId/reject', asyncHandler(transitionShop('reject', true)));
platformShopRouter.post('/:shopId/suspend', asyncHandler(transitionShop('suspend', true)));
platformShopRouter.post('/:shopId/reactivate', asyncHandler(transitionShop('reactivate', false)));
platformShopRouter.get('/:shopId/analytics', asyncHandler(async (req, res) => res.json({ success: true, data: await platformAdminService.analytics(platformShopIdSchema.parse(req.params.shopId), platformTrendSchema.parse(req.query)) })));
platformShopRouter.get('/:shopId/audit', asyncHandler(async (req, res) => res.json({ success: true, data: await platformAdminService.audit(platformShopIdSchema.parse(req.params.shopId), platformPageSchema.parse(req.query)) })));
platformShopRouter.get('/:shopId/admins', asyncHandler(async (req, res) => res.json({ success: true, data: await platformAdminService.admins(platformShopIdSchema.parse(req.params.shopId), platformPageSchema.parse(req.query)) })));
platformShopRouter.patch('/:shopId/status', asyncHandler(async (req, res) => { const input = platformShopStatusSchema.parse(req.body); res.json({ success: true, data: await platformAdminService.setShopStatus(platformShopIdSchema.parse(req.params.shopId), input.status, input.reason, req.auth!, platformAudit(req)) }); }));
platformShopRouter.patch('/:shopId/admins/:memberId/status', asyncHandler(async (req, res) => { const input = platformMemberStatusSchema.parse(req.body); res.json({ success: true, data: await platformAdminService.setMemberStatus(platformShopIdSchema.parse(req.params.shopId), platformShopIdSchema.parse(req.params.memberId), input.status, input.reason, req.auth!, platformAudit(req)) }); }));
platformShopRouter.patch(
  '/:shopId/admins/:memberId/password',
  asyncHandler(async (req, res) => {
    const input = platformMemberPasswordSchema.parse(req.body);

    const data = await platformAdminService.setMemberPassword(
      platformShopIdSchema.parse(req.params.shopId),
      platformShopIdSchema.parse(req.params.memberId),
      input.password,
      req.auth!,
      platformAudit(req)
    );

    res.json({ success: true, data });
  })
);
platformShopRouter.get('/:identifier', asyncHandler(getShopBySlug));

export const tenantShopRouter = Router();
tenantShopRouter.get('/', requireGlobalStorefrontOperational, requireTenantActive, asyncHandler(getCurrentShop));
tenantShopRouter.get('/admin', authenticate, requireTenantRole('shop_owner', 'shop_admin'), asyncHandler(getCurrentShop));
