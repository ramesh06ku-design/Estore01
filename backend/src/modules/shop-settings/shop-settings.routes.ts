import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { shopSettingsService } from './shop-settings.service.js';
import { shopSettingsSchema } from './shop-settings.validation.js';
const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });
export const adminShopSettingsRouter = Router(); adminShopSettingsRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminShopSettingsRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await shopSettingsService.get(req.tenant!.shopId) })));
adminShopSettingsRouter.patch('/', asyncHandler(async (req, res) => res.json({ success: true, data: await shopSettingsService.update(req.tenant!.shopId, shopSettingsSchema.parse(req.body), req.auth!, audit(req)) })));
