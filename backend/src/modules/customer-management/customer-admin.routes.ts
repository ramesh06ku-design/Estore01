import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { customerAdminService } from './customer-admin.service.js';
import { customerDirectorySchema, customerHistorySchema, customerIdSchema, customerStatusSchema } from './customer-admin.validation.js';

const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });
export const adminCustomerRouter = Router();
adminCustomerRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminCustomerRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await customerAdminService.list(req.tenant!.shopId, customerDirectorySchema.parse(req.query)) })));
adminCustomerRouter.get('/:customerId', asyncHandler(async (req, res) => res.json({ success: true, data: await customerAdminService.profile(req.tenant!.shopId, customerIdSchema.parse(req.params.customerId)) })));
adminCustomerRouter.get('/:customerId/orders', asyncHandler(async (req, res) => res.json({ success: true, data: await customerAdminService.orders(req.tenant!.shopId, customerIdSchema.parse(req.params.customerId), customerHistorySchema.parse(req.query)) })));
adminCustomerRouter.get('/:customerId/returns', asyncHandler(async (req, res) => res.json({ success: true, data: await customerAdminService.returns(req.tenant!.shopId, customerIdSchema.parse(req.params.customerId), customerHistorySchema.parse(req.query)) })));
adminCustomerRouter.patch('/:customerId/status', asyncHandler(async (req, res) => { const input = customerStatusSchema.parse(req.body); res.json({ success: true, data: await customerAdminService.setStatus(req.tenant!.shopId, customerIdSchema.parse(req.params.customerId), input.status, input.reason, req.auth!, audit(req)) }); }));
