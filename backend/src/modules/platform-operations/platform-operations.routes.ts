import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireRole, requireTenantRole } from '../auth/auth.middleware.js';
import { platformOperationsService } from './platform-operations.service.js';
import { auditQuerySchema, idSchema, messageSchema, settingsPatchSchema, supportCreateSchema, supportListSchema, supportUpdateSchema } from './platform-operations.validation.js';
const audit = (req: Request) => ({ requestId: req.requestId, actor: req.auth, shopId: req.tenant?.shopId });

export const platformSettingsRouter = Router(); platformSettingsRouter.use(authenticate, requireRole('super_admin'));
platformSettingsRouter.get('/', asyncHandler(async (_req, res) => res.json({ success: true, data: await platformOperationsService.settings() })));
platformSettingsRouter.patch('/', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.updateSettings(settingsPatchSchema.parse(req.body), req.auth!, audit(req)) })));

export const platformOperationsRouter = Router(); platformOperationsRouter.use(authenticate, requireRole('super_admin'));
platformOperationsRouter.get('/status', asyncHandler(async (_req, res) => res.json({ success: true, data: await platformOperationsService.operations() })));
platformOperationsRouter.get('/providers', (_req, res) => res.json({ success: true, data: platformOperationsService.providers() }));

export const platformAuditRouter = Router(); platformAuditRouter.use(authenticate, requireRole('super_admin'));
platformAuditRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.audit(auditQuerySchema.parse(req.query)) })));
platformAuditRouter.get('/:id', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.auditEvent(idSchema.parse(req.params.id)) })));

export const platformSupportRouter = Router(); platformSupportRouter.use(authenticate, requireRole('super_admin'));
platformSupportRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.tickets(supportListSchema.parse(req.query)) })));
platformSupportRouter.get('/assignees', asyncHandler(async (_req, res) => res.json({ success: true, data: await platformOperationsService.assignees() })));
platformSupportRouter.get('/:id', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.ticket(idSchema.parse(req.params.id)) })));
platformSupportRouter.patch('/:id', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.updateTicket(idSchema.parse(req.params.id), supportUpdateSchema.parse(req.body), req.auth!, audit(req)) })));
platformSupportRouter.post('/:id/messages', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await platformOperationsService.addMessage(idSchema.parse(req.params.id), req.auth!, messageSchema.parse(req.body).message, audit(req)) })));

export const tenantSupportRouter = Router(); tenantSupportRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
tenantSupportRouter.post('/', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await platformOperationsService.createTicket(req.tenant!.shopId, req.auth!, supportCreateSchema.parse(req.body), audit(req)) })));
tenantSupportRouter.get('/', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.tickets(supportListSchema.omit({ shopId: true, assignedTo: true }).parse(req.query), req.tenant!.shopId) })));
tenantSupportRouter.get('/:id', asyncHandler(async (req, res) => res.json({ success: true, data: await platformOperationsService.ticket(idSchema.parse(req.params.id), req.tenant!.shopId) })));
tenantSupportRouter.post('/:id/messages', asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await platformOperationsService.addMessage(idSchema.parse(req.params.id), req.auth!, messageSchema.parse(req.body).message, audit(req), req.tenant!.shopId) })));
