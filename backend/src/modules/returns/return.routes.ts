import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireRole, requireTenantRole } from '../auth/auth.middleware.js';
import { refundService } from '../refunds/refund.service.js';
import { initiateRefundSchema, manualRefundSchema, refundListSchema } from '../refunds/refund.validation.js';
import { returnService } from './return.service.js';
import { addEvidenceSchema, createReturnSchema, decisionSchema, inspectionSchema, returnIdSchema, returnListSchema, returnSettingsSchema, reverseShipmentSchema, transitionReturnSchema } from './return.validation.js';

const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant!.shopId });

export const customerReturnRouter = Router();
customerReturnRouter.use(authenticate, requireTenantRole('customer'));
customerReturnRouter.post('/returns', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await returnService.create(req.tenant!.shopId, req.auth!.subject, createReturnSchema.parse(req.body), req.auth!, audit(req)) })));
customerReturnRouter.get('/returns', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.list(req.tenant!.shopId, returnListSchema.parse(req.query), req.auth!.subject) })));
customerReturnRouter.get('/returns/:returnId', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.detail(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), req.auth!.subject) })));
customerReturnRouter.post('/returns/:returnId/evidence', asyncHandler(async (req, res) => { const { evidence } = addEvidenceSchema.parse(req.body); res.status(201).json({ success: true, data: await returnService.addEvidence(req.tenant!.shopId, req.auth!.subject, returnIdSchema.parse(req.params.returnId), evidence, req.auth!, audit(req)) }); }));
customerReturnRouter.get('/returns/:returnId/refunds', asyncHandler(async (req, res) => res.json({ success: true, data: await refundService.forReturn(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), req.auth!.subject) })));

export const adminReturnRouter = Router();
adminReturnRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
adminReturnRouter.get('/settings', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.settings(req.tenant!.shopId) })));
adminReturnRouter.put('/settings', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.updateSettings(req.tenant!.shopId, returnSettingsSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.list(req.tenant!.shopId, returnListSchema.parse(req.query)) })));
adminReturnRouter.get('/refunds/history', asyncHandler(async (req, res) => { const { limit } = refundListSchema.parse(req.query); res.json({ success: true, data: await refundService.history(req.tenant!.shopId, limit) }); }));
adminReturnRouter.get('/refunds/exceptions', asyncHandler(async (req, res) => { const { limit } = refundListSchema.parse(req.query); res.json({ success: true, data: await refundService.exceptions(req.tenant!.shopId, limit) }); }));
adminReturnRouter.get('/:returnId', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.detail(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId)) })));
adminReturnRouter.post('/:returnId/decision', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.decide(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), decisionSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.patch('/:returnId/status', asyncHandler(async (req, res) => { const input = transitionReturnSchema.parse(req.body); res.json({ success: true, data: await returnService.transition(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), input.status, input.note, req.auth!, audit(req)) }); }));
adminReturnRouter.post('/:returnId/reverse-shipment', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await returnService.createReverseShipment(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), reverseShipmentSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.patch('/:returnId/reverse-shipment/status', asyncHandler(async (req, res) => { const input = transitionReturnSchema.parse(req.body); res.json({ success: true, data: await returnService.updateReverseShipment(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), input.status, input.note, req.auth!, audit(req)) }); }));
adminReturnRouter.post('/:returnId/inspection', asyncHandler(async (req, res) => res.json({ success: true, data: await returnService.inspect(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), inspectionSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.post('/:returnId/refunds/gateway', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await refundService.initiate(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), initiateRefundSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.post('/:returnId/refunds/direct-upi', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await refundService.recordManual(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId), manualRefundSchema.parse(req.body), req.auth!, audit(req)) })));
adminReturnRouter.get('/:returnId/refunds', asyncHandler(async (req, res) => res.json({ success: true, data: await refundService.forReturn(req.tenant!.shopId, returnIdSchema.parse(req.params.returnId)) })));

export const platformRefundRouter = Router();
platformRefundRouter.use(authenticate, requireRole('super_admin'));
platformRefundRouter.get('/exceptions', asyncHandler(async (req, res) => { const { limit } = refundListSchema.parse(req.query); res.json({ success: true, data: await refundService.exceptions(undefined, limit) }); }));
platformRefundRouter.get('/:refundId/audit', asyncHandler(async (req, res) => res.json({ success: true, data: await refundService.audit(returnIdSchema.parse(req.params.refundId)) })));
