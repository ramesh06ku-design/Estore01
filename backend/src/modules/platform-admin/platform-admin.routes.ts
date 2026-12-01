import { Router, type Request } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireRole } from '../auth/auth.middleware.js';
import { platformAdminService } from './platform-admin.service.js';
import { platformTrendSchema } from './platform-admin.validation.js';

export const platformAdminDashboardRouter = Router();
platformAdminDashboardRouter.use(authenticate, requireRole('super_admin'));
platformAdminDashboardRouter.get('/overview', asyncHandler(async (_req, res) => res.json({ success: true, data: await platformAdminService.overview() })));
platformAdminDashboardRouter.get('/trends', asyncHandler(async (req, res) => res.json({ success: true, data: await platformAdminService.trends(platformTrendSchema.parse(req.query)) })));

export function platformAudit(req: Request) { return { requestId: req.requestId, actor: req.auth! }; }
