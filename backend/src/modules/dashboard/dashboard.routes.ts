import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { dashboardService } from './dashboard.service.js';
import { dashboardInventorySchema, dashboardListSchema, dashboardRangeSchema } from './dashboard.validation.js';

export const adminDashboardRouter = Router();
adminDashboardRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminDashboardRouter.get('/overview', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.overview(req.tenant!.shopId) })));
adminDashboardRouter.get('/sales', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.sales(req.tenant!.shopId, dashboardRangeSchema.parse(req.query)) })));
adminDashboardRouter.get('/inventory', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.inventory(req.tenant!.shopId, dashboardInventorySchema.parse(req.query)) })));
adminDashboardRouter.get('/orders', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.orders(req.tenant!.shopId, dashboardListSchema.parse(req.query)) })));
adminDashboardRouter.get('/payments', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.payments(req.tenant!.shopId, dashboardListSchema.parse(req.query)) })));
adminDashboardRouter.get('/fulfillment', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.fulfillment(req.tenant!.shopId, dashboardListSchema.parse(req.query)) })));
adminDashboardRouter.get('/alerts', asyncHandler(async (req, res) => res.json({ success: true, data: await dashboardService.alerts(req.tenant!.shopId, dashboardListSchema.parse(req.query)) })));
