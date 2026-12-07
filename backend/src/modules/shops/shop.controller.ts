import type { Request, Response } from 'express';
import { createShopSchema, optionalShopStatusReasonSchema, shopStatusReasonSchema } from './shop.validation.js';
import { shopService } from './shop.service.js';
import { platformAdminService } from '../platform-admin/platform-admin.service.js';
import { platformShopListSchema } from '../platform-admin/platform-admin.validation.js';
import { shopSettingsService } from '../shop-settings/shop-settings.service.js';

export async function createShop(req: Request, res: Response): Promise<void> {
  const input = createShopSchema.parse(req.body);
  const result = await shopService.create(input);
  res.status(201).json({ success: true, data: result });
}

export async function getShopBySlug(req: Request, res: Response): Promise<void> {
  const result = await platformAdminService.detail(req.params.identifier ?? '');
  res.json({ success: true, data: result });
}

export async function listShops(req: Request, res: Response): Promise<void> {
  const query = platformShopListSchema.parse(req.query);
  const result = await platformAdminService.shops(query);
  res.json({ success: true, data: result });
}

function auditContext(req: Request) {
  return { requestId: req.requestId, actor: req.auth! };
}

export function transitionShop(action: 'approve' | 'reject' | 'suspend' | 'reactivate', reasonRequired: boolean) {
  return async (req: Request, res: Response): Promise<void> => {
    const input = reasonRequired ? shopStatusReasonSchema.parse(req.body) : optionalShopStatusReasonSchema.parse(req.body);
    const result = await shopService.transition(
      req.params.shopId ?? '', action, input.reason, req.auth!, auditContext(req),
    );
    res.json({ success: true, data: result });
  };
}

export async function getCurrentShop(req: Request, res: Response): Promise<void> {
  const presentation = await shopSettingsService.publicGet(req.tenant!.shopId);
  res.json({ success: true, data: {
    shop: { ...req.tenant, ...presentation.shop, shopId: req.tenant!.shopId },
    media: presentation.media,
  } });
}
