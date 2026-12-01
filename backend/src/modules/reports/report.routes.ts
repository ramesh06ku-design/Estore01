import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { dashboardRangeSchema } from '../dashboard/dashboard.validation.js';
import { reportService } from './report.service.js';
import { fulfillmentReportSchema, inventoryReportSchema, orderReportSchema, paymentReportSchema, productReportSchema, refundReportSchema, reportListSchema, returnReportSchema } from './report.validation.js';

export const adminReportRouter = Router();
adminReportRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminReportRouter.get('/sales', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.sales(req.tenant!.shopId, dashboardRangeSchema.parse(req.query)) })));
adminReportRouter.get('/orders', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.orders(req.tenant!.shopId, orderReportSchema.parse(req.query)) })));
adminReportRouter.get('/payments', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.payments(req.tenant!.shopId, paymentReportSchema.parse(req.query)) })));
adminReportRouter.get('/refunds', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.refunds(req.tenant!.shopId, refundReportSchema.parse(req.query)) })));
adminReportRouter.get('/products', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.products(req.tenant!.shopId, productReportSchema.parse(req.query)) })));
adminReportRouter.get('/inventory', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.inventory(req.tenant!.shopId, inventoryReportSchema.parse(req.query)) })));
adminReportRouter.get('/fulfillment', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.fulfillment(req.tenant!.shopId, fulfillmentReportSchema.parse(req.query)) })));
adminReportRouter.get('/returns', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.returns(req.tenant!.shopId, returnReportSchema.parse(req.query)) })));
adminReportRouter.get('/customers', asyncHandler(async (req, res) => res.json({ success: true, data: await reportService.customers(req.tenant!.shopId, reportListSchema.parse(req.query)) })));
