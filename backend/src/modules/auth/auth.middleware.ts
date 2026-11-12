import type { RequestHandler } from 'express';
import { AppError } from '../../common/errors/app-error.js';
import { asyncHandler } from '../../common/utils/async-handler.js';
import type { Role, TenantRole } from './auth.types.js';
import { assertActiveSession } from './session.service.js';
import { verifyAccessToken } from './token.js';

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const authorization = req.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    throw new AppError(401, 'Authentication required', 'AUTH_REQUIRED');
  }
  try {
    req.auth = await verifyAccessToken(authorization.slice(7));
  } catch {
    throw new AppError(401, 'Invalid or expired access token', 'INVALID_TOKEN');
  }
  await assertActiveSession(req.auth);
  next();
});

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'));
      return;
    }
    next();
  };
}

export function requireTenantRole(...roles: TenantRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth || req.auth.role === 'super_admin' || !roles.includes(req.auth.role)) {
      next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'));
      return;
    }
    if (!req.tenant || req.auth.shopId !== req.tenant.shopId) {
      next(new AppError(403, 'Token does not belong to this shop', 'CROSS_TENANT_ACCESS_DENIED'));
      return;
    }
    next();
  };
}
