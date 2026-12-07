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
import { adminShippingRouter, customerShippingRouter } from '../modules/shipping/shipping.routes.js';
import { adminShipmentRouter, customerShipmentRouter, providerShipmentRouter } from '../modules/shipments/shipment.routes.js';
import { adminReturnRouter, customerReturnRouter, platformRefundRouter } from '../modules/returns/return.routes.js';
import { adminDashboardRouter } from '../modules/dashboard/dashboard.routes.js';
import { adminCustomerRouter } from '../modules/customer-management/customer-admin.routes.js';
import { adminReportRouter } from '../modules/reports/report.routes.js';
import { adminShopSettingsRouter } from '../modules/shop-settings/shop-settings.routes.js';
import { platformAdminDashboardRouter } from '../modules/platform-admin/platform-admin.routes.js';
import { platformBillingRouter, tenantBillingRouter } from '../modules/billing/billing.routes.js';
import { platformAuditRouter, platformOperationsRouter, platformSettingsRouter, platformSupportRouter, tenantSupportRouter } from '../modules/platform-operations/platform-operations.routes.js';
import { customerSelfServiceRouter } from '../modules/customers/customer-self-service.routes.js';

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
router.use('/platform/admin/dashboard', platformAdminDashboardRouter);
router.use('/platform/billing', platformBillingRouter);
router.use('/platform/settings', platformSettingsRouter);
router.use('/platform/operations', platformOperationsRouter);
router.use('/platform/audit', platformAuditRouter);
router.use('/platform/support', platformSupportRouter);
router.use('/platform/payments', platformPaymentRouter);
router.use('/platform/refunds', platformRefundRouter);
router.use('/provider', providerPaymentRouter);
router.use('/provider/shiprocket', providerShipmentRouter);
router.use('/tenant', resolveTenant);
router.use('/tenant/auth', tenantAuthRouter);
router.use('/tenant/shop', tenantShopRouter);
router.use('/tenant/members', shopMemberRouter);
router.use('/tenant/admin/catalog', adminCatalogRouter);
router.use('/tenant/storefront', storefrontRouter);
router.use('/tenant/customer', customerCommerceRouter);
router.use('/tenant/customer', customerSelfServiceRouter);
router.use('/tenant/admin/orders', adminOrderRouter);
router.use('/tenant/admin/shipping', adminShippingRouter);
router.use('/tenant/admin/shipments', adminShipmentRouter);
router.use('/tenant/admin/returns', adminReturnRouter);
router.use('/tenant/admin/dashboard', adminDashboardRouter);
router.use('/tenant/admin/customers', adminCustomerRouter);
router.use('/tenant/admin/reports', adminReportRouter);
router.use('/tenant/admin/settings', adminShopSettingsRouter);
router.use('/tenant/admin/billing', tenantBillingRouter);
router.use('/tenant/admin/support', tenantSupportRouter);
router.use('/tenant/customer/shipping', customerShippingRouter);
router.use('/tenant/customer', customerShipmentRouter);
router.use('/tenant/customer', customerReturnRouter);
router.use('/tenant/customer', customerPaymentRouter);
router.use('/tenant/admin/payments', adminPaymentRouter);

export default router;
