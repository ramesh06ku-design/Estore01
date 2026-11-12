import { Router } from 'express';
import { asyncHandler } from '../common/utils/async-handler.js';
import { checkDatabase } from '../config/database.js';
import { platformAuthRouter, tenantAuthRouter } from '../modules/auth/auth.routes.js';
import { platformShopRouter, tenantShopRouter } from '../modules/shops/shop.routes.js';
import { resolveTenant } from '../modules/tenants/tenant.middleware.js';
import { shopMemberRouter } from '../modules/shop-members/shop-member.routes.js';
import { adminCatalogRouter, storefrontRouter } from '../modules/catalog.routes.js';
import { adminOrderRouter, customerCommerceRouter } from '../modules/commerce.routes.js';
import { adminPaymentRouter, customerPaymentRouter, platformPaymentRouter, providerPaymentRouter } from '../modules/payments/payment.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, status: 'alive' });
});

router.get('/health/ready', asyncHandler(async (_req, res) => {
  if (!await checkDatabase()) {
    res.status(503).json({ success: false, status: 'not_ready' });
    return;
  }
  res.json({ success: true, status: 'ready' });
}));

router.use('/platform/auth', platformAuthRouter);
router.use('/platform/shops', platformShopRouter);
router.use('/platform/payments', platformPaymentRouter);
router.use('/provider', providerPaymentRouter);
router.use('/tenant', resolveTenant);
router.use('/tenant/auth', tenantAuthRouter);
router.use('/tenant/shop', tenantShopRouter);
router.use('/tenant/members', shopMemberRouter);
router.use('/tenant/admin/catalog', adminCatalogRouter);
router.use('/tenant/storefront', storefrontRouter);
router.use('/tenant/customer', customerCommerceRouter);
router.use('/tenant/admin/orders', adminOrderRouter);
router.use('/tenant/customer', customerPaymentRouter);
router.use('/tenant/admin/payments', adminPaymentRouter);

export default router;
