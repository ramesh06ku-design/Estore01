import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { requireStorefrontOperational } from '../shops/storefront-access.middleware.js';
import { requireGlobalCommerceOperational } from '../platform-operations/platform-operations.middleware.js';
import { shippingService } from './shipping.service.js';
import {
  shippingQuoteInputSchema,
  shippingSettingsInputSchema,
  shippingZoneCreateSchema,
  shippingZoneIdSchema,
  shippingZoneUpdateSchema,
} from './shipping.validation.js';

const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });

export const adminShippingRouter = Router();
adminShippingRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminShippingRouter.get('/settings', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shippingService.getSettings(req.tenant!.shopId) });
}));
adminShippingRouter.put('/settings', asyncHandler(async (req, res) => {
  const settings = await shippingService.updateSettings(
    req.tenant!.shopId,
    shippingSettingsInputSchema.parse(req.body),
    req.auth!,
    audit(req),
  );
  res.json({ success: true, data: settings });
}));
adminShippingRouter.get('/zones', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shippingService.listZones(req.tenant!.shopId) });
}));
adminShippingRouter.post('/zones', asyncHandler(async (req, res) => {
  const zone = await shippingService.createZone(
    req.tenant!.shopId,
    shippingZoneCreateSchema.parse(req.body),
    req.auth!,
    audit(req),
  );
  res.status(201).json({ success: true, data: zone });
}));
adminShippingRouter.patch('/zones/:zoneId', asyncHandler(async (req, res) => {
  const zone = await shippingService.updateZone(
    req.tenant!.shopId,
    shippingZoneIdSchema.parse(req.params.zoneId),
    shippingZoneUpdateSchema.parse(req.body),
    req.auth!,
    audit(req),
  );
  res.json({ success: true, data: zone });
}));
adminShippingRouter.delete('/zones/:zoneId', asyncHandler(async (req, res) => {
  await shippingService.archiveZone(
    req.tenant!.shopId,
    shippingZoneIdSchema.parse(req.params.zoneId),
    req.auth!,
    audit(req),
  );
  res.status(204).send();
}));

export const customerShippingRouter = Router();
customerShippingRouter.use(authenticate, requireTenantRole('customer'));
customerShippingRouter.post('/quote', requireGlobalCommerceOperational, requireStorefrontOperational, asyncHandler(async (req, res) => {
  const quote = await shippingService.quoteCart(
    req.tenant!.shopId,
    req.auth!.subject,
    shippingQuoteInputSchema.parse(req.body),
  );
  res.json({ success: true, data: quote });
}));
