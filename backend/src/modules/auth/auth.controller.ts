import type { Request, Response } from 'express';
import { resetPassword, verifyEmail } from './action-token.service.js';
import { authService } from './auth.service.js';
import type { AuthDomain } from './auth.types.js';
import {
  changePasswordSchema, customerRegistrationSchema, forgotPasswordSchema, loginSchema,
  refreshTokenSchema, resetPasswordSchema, verifyEmailSchema,
} from './auth.validation.js';
import { rotateRefreshToken } from './session.service.js';

function auditContext(req: Request) {
  return { requestId: req.requestId, ...(req.auth ? { actor: req.auth } : {}), ...(req.tenant ? { shopId: req.tenant.shopId } : {}) };
}

export async function registerCustomer(req: Request, res: Response): Promise<void> {
  const result = await authService.registerCustomer(
    req.tenant!.shopId,
    customerRegistrationSchema.parse(req.body),
    auditContext(req),
  );
  res.status(201).json({ success: true, data: result });
}

export async function loginCustomer(req: Request, res: Response): Promise<void> {
  const result = await authService.loginCustomer(req.tenant!.shopId, loginSchema.parse(req.body), auditContext(req));
  res.json({ success: true, data: result });
}

export async function loginShopMember(req: Request, res: Response): Promise<void> {
  const result = await authService.loginShopMember(req.tenant!.shopId, loginSchema.parse(req.body), auditContext(req));
  res.json({ success: true, data: result });
}

export async function loginPlatformAdmin(req: Request, res: Response): Promise<void> {
  const result = await authService.loginPlatformAdmin(loginSchema.parse(req.body), auditContext(req));
  res.json({ success: true, data: result });
}

export function refresh(domain: AuthDomain) {
  return async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = refreshTokenSchema.parse(req.body);
    const result = await rotateRefreshToken(
      refreshToken,
      { domain, ...(req.tenant ? { shopId: req.tenant.shopId } : {}) },
      auditContext(req),
    );
    res.json({ success: true, data: result });
  };
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(req.auth!, auditContext(req));
  res.status(204).send();
}

export async function logoutAll(req: Request, res: Response): Promise<void> {
  await authService.logoutAll(req.auth!, auditContext(req));
  res.status(204).send();
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const input = changePasswordSchema.parse(req.body);
  await authService.changePassword(req.auth!, input.currentPassword, input.newPassword, auditContext(req));
  res.status(204).send();
}

export function forgotPassword(domain: AuthDomain) {
  return async (req: Request, res: Response): Promise<void> => {
    const { email } = forgotPasswordSchema.parse(req.body);
    await authService.requestAccountToken(domain, email, req.tenant?.shopId, 'password_reset');
    res.status(202).json({ success: true, message: 'If the account exists, password reset instructions will be sent' });
  };
}

export function requestEmailVerification(domain: AuthDomain) {
  return async (req: Request, res: Response): Promise<void> => {
    const { email } = forgotPasswordSchema.parse(req.body);
    await authService.requestAccountToken(domain, email, req.tenant?.shopId, 'email_verification');
    res.status(202).json({ success: true, message: 'If verification is required, instructions will be sent' });
  };
}

export function completePasswordReset(domain: AuthDomain) {
  return async (req: Request, res: Response): Promise<void> => {
    const input = resetPasswordSchema.parse(req.body);
    await resetPassword(
      input.token,
      input.newPassword,
      { domain, ...(req.tenant ? { shopId: req.tenant.shopId } : {}) },
      auditContext(req),
    );
    res.status(204).send();
  };
}

export function completeEmailVerification(domain: AuthDomain) {
  return async (req: Request, res: Response): Promise<void> => {
    const { token } = verifyEmailSchema.parse(req.body);
    await verifyEmail(
      token,
      { domain, ...(req.tenant ? { shopId: req.tenant.shopId } : {}) },
      auditContext(req),
    );
    res.status(204).send();
  };
}
