import { Router, type Request } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { receiveShiprocketWebhook, shipmentService, verifyShiprocketWebhookToken } from './shipment.service.js';
import {
  carrierActionSchema, createShipmentSchema, fulfillmentSettingsSchema, shipmentIdSchema,
  shipmentListSchema, shipmentNoteSchema, shipmentStatusInputSchema, trackingEventInputSchema,
} from './shipment.validation.js';

const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });

export const adminShipmentRouter = Router();
adminShipmentRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminShipmentRouter.get('/provider-settings', asyncHandler(async (req, res) => res.json({ success: true, data: await shipmentService.settings(req.tenant!.shopId) })));
adminShipmentRouter.put('/provider-settings', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.updateSettings(req.tenant!.shopId, fulfillmentSettingsSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminShipmentRouter.post('/', asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await shipmentService.create(req.tenant!.shopId, createShipmentSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminShipmentRouter.get('/', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.list(req.tenant!.shopId, shipmentListSchema.parse(req.query)) });
}));
adminShipmentRouter.get('/:shipmentId', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.detail(req.tenant!.shopId, shipmentIdSchema.parse(req.params.shipmentId)) });
}));
adminShipmentRouter.patch('/:shipmentId/status', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.transition(req.tenant!.shopId, shipmentIdSchema.parse(req.params.shipmentId), shipmentStatusInputSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminShipmentRouter.post('/:shipmentId/tracking-events', asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await shipmentService.addTracking(req.tenant!.shopId, shipmentIdSchema.parse(req.params.shipmentId), trackingEventInputSchema.parse(req.body), req.auth!, audit(req)) });
}));
adminShipmentRouter.post('/:shipmentId/notes', asyncHandler(async (req, res) => {
  const { note } = shipmentNoteSchema.parse(req.body);
  await shipmentService.addNote(req.tenant!.shopId, shipmentIdSchema.parse(req.params.shipmentId), note, req.auth!, audit(req));
  res.status(204).send();
}));
adminShipmentRouter.post('/:shipmentId/carrier-actions', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.carrierAction(req.tenant!.shopId, shipmentIdSchema.parse(req.params.shipmentId), carrierActionSchema.parse(req.body), req.auth!, audit(req)) });
}));

export const customerShipmentRouter = Router();
customerShipmentRouter.use(authenticate, requireTenantRole('customer'));
customerShipmentRouter.get('/orders/:orderId/shipments', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.customerOrderShipments(req.tenant!.shopId, req.auth!.subject, shipmentIdSchema.parse(req.params.orderId)) });
}));
customerShipmentRouter.get('/shipments/:shipmentId/tracking', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await shipmentService.customerTracking(req.tenant!.shopId, req.auth!.subject, shipmentIdSchema.parse(req.params.shipmentId)) });
}));

export const providerShipmentRouter = Router();
providerShipmentRouter.post('/webhook', asyncHandler(async (req, res) => {
  verifyShiprocketWebhookToken(req.get('x-api-key'));
  if (!req.rawBody) throw new AppError(400, 'Raw webhook body is required', 'RAW_BODY_REQUIRED');
  res.json({ success: true, data: await receiveShiprocketWebhook(req.rawBody, req.body) });
}));
