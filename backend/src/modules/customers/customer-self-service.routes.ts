import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { customerSelfService } from './customer-self-service.service.js';
import { addressIdSchema, customerProfileSchema, savedAddressSchema } from './customer-self-service.validation.js';

export const customerSelfServiceRouter = Router();
customerSelfServiceRouter.use(authenticate, requireTenantRole('customer'));
customerSelfServiceRouter.get('/profile', asyncHandler(async (req, res) => res.json({ success: true, data: await customerSelfService.profile(req.tenant!.shopId, req.auth!.subject) })));
customerSelfServiceRouter.patch('/profile', asyncHandler(async (req, res) => res.json({ success: true, data: await customerSelfService.updateProfile(req.tenant!.shopId, req.auth!.subject, customerProfileSchema.parse(req.body)) })));
customerSelfServiceRouter.post('/addresses', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await customerSelfService.addAddress(req.tenant!.shopId, req.auth!.subject, savedAddressSchema.parse(req.body)) })));
customerSelfServiceRouter.put('/addresses/:addressId', asyncHandler(async (req, res) => res.json({ success: true, data: await customerSelfService.updateAddress(req.tenant!.shopId, req.auth!.subject, addressIdSchema.parse(req.params.addressId), savedAddressSchema.parse(req.body)) })));
customerSelfServiceRouter.delete('/addresses/:addressId', asyncHandler(async (req, res) => res.json({ success: true, data: await customerSelfService.removeAddress(req.tenant!.shopId, req.auth!.subject, addressIdSchema.parse(req.params.addressId)) })));
