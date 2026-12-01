import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { env } from '../../config/env.js';
import { authenticate, requireTenantRole } from './auth.middleware.js';
import {
  changePassword, completeEmailVerification, completePasswordReset, forgotPassword,
  loginCustomer, loginPlatformAdmin, loginShopMember, logout, logoutAll, refresh,
  registerCustomer, requestEmailVerification,
} from './auth.controller.js';
import { requireStorefrontOperational } from '../shops/storefront-access.middleware.js';
import { requireGlobalStorefrontOperational } from '../platform-operations/platform-operations.middleware.js';

function authLimiter() {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
      success: false, error: { code: 'AUTH_RATE_LIMITED', message: 'Too many authentication attempts' },
    }),
  });
}

export const tenantAuthRouter = Router();
tenantAuthRouter.use(authLimiter());
tenantAuthRouter.post('/customers/register', requireGlobalStorefrontOperational, requireStorefrontOperational, asyncHandler(registerCustomer));
tenantAuthRouter.post('/customers/login', asyncHandler(loginCustomer));
tenantAuthRouter.post('/customers/refresh', asyncHandler(refresh('customer')));
tenantAuthRouter.post('/customers/forgot-password', asyncHandler(forgotPassword('customer')));
tenantAuthRouter.post('/customers/reset-password', asyncHandler(completePasswordReset('customer')));
tenantAuthRouter.post('/customers/request-verification', asyncHandler(requestEmailVerification('customer')));
tenantAuthRouter.post('/customers/verify-email', asyncHandler(completeEmailVerification('customer')));
tenantAuthRouter.post('/shop-admin/login', asyncHandler(loginShopMember));
tenantAuthRouter.post('/shop-admin/refresh', asyncHandler(refresh('shop_member')));
tenantAuthRouter.post('/shop-admin/forgot-password', asyncHandler(forgotPassword('shop_member')));
tenantAuthRouter.post('/shop-admin/reset-password', asyncHandler(completePasswordReset('shop_member')));
tenantAuthRouter.post('/shop-admin/request-verification', asyncHandler(requestEmailVerification('shop_member')));
tenantAuthRouter.post('/shop-admin/verify-email', asyncHandler(completeEmailVerification('shop_member')));
tenantAuthRouter.post('/logout', authenticate, requireTenantRole('customer', 'shop_owner', 'shop_admin'), asyncHandler(logout));
tenantAuthRouter.post('/logout-all', authenticate, requireTenantRole('customer', 'shop_owner', 'shop_admin'), asyncHandler(logoutAll));
tenantAuthRouter.post('/password/change', authenticate, requireTenantRole('customer', 'shop_owner', 'shop_admin'), asyncHandler(changePassword));

export const platformAuthRouter = Router();
platformAuthRouter.use(authLimiter());
platformAuthRouter.post('/login', asyncHandler(loginPlatformAdmin));
platformAuthRouter.post('/refresh', asyncHandler(refresh('platform')));
platformAuthRouter.post('/forgot-password', asyncHandler(forgotPassword('platform')));
platformAuthRouter.post('/reset-password', asyncHandler(completePasswordReset('platform')));
platformAuthRouter.post('/request-verification', asyncHandler(requestEmailVerification('platform')));
platformAuthRouter.post('/verify-email', asyncHandler(completeEmailVerification('platform')));
platformAuthRouter.post('/logout', authenticate, asyncHandler(logout));
platformAuthRouter.post('/logout-all', authenticate, asyncHandler(logoutAll));
platformAuthRouter.post('/password/change', authenticate, asyncHandler(changePassword));
