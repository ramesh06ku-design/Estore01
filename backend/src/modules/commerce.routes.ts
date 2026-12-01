import { Router, type Request } from 'express';
import { z } from 'zod';
import { AppError } from '../common/errors/app-error.js';
import { asyncHandler } from '../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from './auth/auth.middleware.js';
import { cartService } from './carts/cart.service.js';
import { addCartLineSchema, updateCartLineSchema } from './carts/cart.validation.js';
import { orderService } from './orders/order.service.js';
import { adminTransitionSchema, checkoutSchema, orderIdSchema, orderListSchema, orderNoteSchema } from './orders/order.validation.js';
import { requireStorefrontOperational } from './shops/storefront-access.middleware.js';
import { requireGlobalCommerceOperational } from './platform-operations/platform-operations.middleware.js';

const lineIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const idempotencyKeySchema = z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/);
const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });

export const customerCommerceRouter = Router();
customerCommerceRouter.use(authenticate, requireTenantRole('customer'));
customerCommerceRouter.get('/cart', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await cartService.get(req.tenant!.shopId, req.auth!.subject) });
}));
customerCommerceRouter.post('/cart/items', requireGlobalCommerceOperational, requireStorefrontOperational, asyncHandler(async (req, res) => {
  const data = await cartService.add(req.tenant!.shopId, req.auth!.subject, addCartLineSchema.parse(req.body));
  res.status(201).json({ success: true, data });
}));
customerCommerceRouter.patch('/cart/items/:lineId', requireGlobalCommerceOperational, requireStorefrontOperational, asyncHandler(async (req, res) => {
  const lineId = lineIdSchema.parse(req.params.lineId);
  const { quantity } = updateCartLineSchema.parse(req.body);
  res.json({ success: true, data: await cartService.update(req.tenant!.shopId, req.auth!.subject, lineId, quantity) });
}));
customerCommerceRouter.delete('/cart/items/:lineId', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await cartService.remove(req.tenant!.shopId, req.auth!.subject, lineIdSchema.parse(req.params.lineId)) });
}));
customerCommerceRouter.delete('/cart', asyncHandler(async (req, res) => {
  await cartService.clear(req.tenant!.shopId, req.auth!.subject);
  res.status(204).send();
}));
customerCommerceRouter.post('/checkout/orders', requireGlobalCommerceOperational, requireStorefrontOperational, asyncHandler(async (req, res) => {
  const rawKey = req.get('idempotency-key');
  if (!rawKey) throw new AppError(400, 'Idempotency-Key header is required', 'IDEMPOTENCY_KEY_REQUIRED');
  const key = idempotencyKeySchema.parse(rawKey);
  const order = await orderService.place(req.tenant!.shopId, req.auth!.subject, key, checkoutSchema.parse(req.body), req.auth!, audit(req));
  res.status(201).json({ success: true, data: order });
}));
customerCommerceRouter.get('/orders', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await orderService.customerList(req.tenant!.shopId, req.auth!.subject, orderListSchema.parse(req.query)) });
}));
customerCommerceRouter.get('/orders/:orderId', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await orderService.customerDetail(req.tenant!.shopId, req.auth!.subject, orderIdSchema.parse(req.params.orderId)) });
}));
customerCommerceRouter.post('/orders/:orderId/cancel', asyncHandler(async (req, res) => {
  await orderService.customerCancel(req.tenant!.shopId, req.auth!.subject, orderIdSchema.parse(req.params.orderId), req.auth!, audit(req));
  res.status(204).send();
}));

export const adminOrderRouter = Router();
adminOrderRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminOrderRouter.get('/stats', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await orderService.stats(req.tenant!.shopId) });
}));
adminOrderRouter.get('/', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await orderService.adminList(req.tenant!.shopId, orderListSchema.parse(req.query)) });
}));
adminOrderRouter.get('/:orderId', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await orderService.adminDetail(req.tenant!.shopId, orderIdSchema.parse(req.params.orderId)) });
}));
adminOrderRouter.patch('/:orderId/status', asyncHandler(async (req, res) => {
  const input = adminTransitionSchema.parse(req.body);
  const order = await orderService.adminTransition(req.tenant!.shopId, orderIdSchema.parse(req.params.orderId), input.status, input.note, req.auth!, audit(req));
  res.json({ success: true, data: order });
}));
adminOrderRouter.post('/:orderId/notes', asyncHandler(async (req, res) => {
  const { note } = orderNoteSchema.parse(req.body);
  res.status(201).json({ success: true, data: await orderService.addNote(req.tenant!.shopId, orderIdSchema.parse(req.params.orderId), note, req.auth!, audit(req)) });
}));
