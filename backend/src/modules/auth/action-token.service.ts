import { AppError } from '../../common/errors/app-error.js';
import mongoose, { type ClientSession } from 'mongoose';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/security/opaque-token.js';
import { env } from '../../config/env.js';
import { emailProvider, type EmailTemplate } from '../../integrations/email/email.provider.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { findAccountByReference, markEmailVerified, updateAccountPassword, type AccountRecord } from './account.service.js';
import { AuthActionTokenModel } from './auth-action-token.model.js';
import { hashPassword } from './password.js';
import { revokeAllIdentitySessions } from './session.service.js';

type Purpose = 'password_reset' | 'email_verification';

function tokenLifetimeMs(purpose: Purpose): number {
  return purpose === 'password_reset'
    ? env.PASSWORD_RESET_TTL_MINUTES * 60_000
    : env.EMAIL_VERIFICATION_TTL_HOURS * 3_600_000;
}

function templateForPurpose(purpose: Purpose): EmailTemplate {
  return purpose === 'password_reset' ? 'password_reset' : 'email_verification';
}

export async function issueAccountActionToken(account: AccountRecord, purpose: Purpose): Promise<void> {
  const rawToken = generateOpaqueToken();
  const now = new Date();
  await AuthActionTokenModel.updateMany(
    { subjectId: account.id, domain: account.domain, purpose, consumedAt: { $exists: false } },
    { $set: { consumedAt: now } },
  ).exec();
  await AuthActionTokenModel.create({
    purpose,
    domain: account.domain,
    subjectId: account.id,
    shopId: account.shopId,
    emailNormalized: account.email,
    tokenHash: hashOpaqueToken(rawToken),
    expiresAt: new Date(now.getTime() + tokenLifetimeMs(purpose)),
  });
  const path = purpose === 'password_reset' ? 'reset-password' : 'verify-email';
  await emailProvider.send({
    to: account.email,
    template: templateForPurpose(purpose),
    variables: { displayName: account.displayName, actionUrl: `${env.PUBLIC_APP_URL}/${path}?token=${encodeURIComponent(rawToken)}` },
  });
}

async function consumeToken(
  rawToken: string,
  purpose: Purpose,
  expected: { domain: AccountRecord['domain']; shopId?: string },
  session: ClientSession,
): Promise<AccountRecord> {
  const tokenHash = hashOpaqueToken(rawToken);
  const token = await AuthActionTokenModel.findOneAndUpdate(
    { tokenHash, purpose, consumedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { consumedAt: new Date() } },
    { new: true },
  ).select('+tokenHash').session(session).exec();
  if (!token) throw new AppError(400, 'Token is invalid, expired, or already used', 'ACTION_TOKEN_INVALID');
  if (token.domain !== expected.domain || (expected.shopId && String(token.shopId) !== expected.shopId)) {
    throw new AppError(400, 'Token is not valid for this account domain', 'ACTION_TOKEN_INVALID');
  }
  const account = await findAccountByReference(token.domain, String(token.subjectId), token.shopId ? String(token.shopId) : undefined);
  if (!account) throw new AppError(400, 'Token is no longer valid', 'ACTION_TOKEN_INVALID');
  return account;
}

export async function resetPassword(
  rawToken: string,
  newPassword: string,
  expected: { domain: AccountRecord['domain']; shopId?: string },
  audit: AuditContext,
): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const account = await consumeToken(rawToken, 'password_reset', expected, session);
      await updateAccountPassword(account, passwordHash, session);
      await revokeAllIdentitySessions({
        domain: account.domain, subjectId: account.id, shopId: account.shopId, reason: 'password_reset',
      }, session);
      await recordAuditEvent({
        ...audit, shopId: account.shopId, action: 'auth.password_reset', targetType: account.domain, targetId: account.id,
      }, session);
    });
  } finally {
    await session.endSession();
  }
}

export async function verifyEmail(
  rawToken: string,
  expected: { domain: AccountRecord['domain']; shopId?: string },
  audit: AuditContext,
): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const account = await consumeToken(rawToken, 'email_verification', expected, session);
      await markEmailVerified(account, session);
      await recordAuditEvent({
        ...audit, shopId: account.shopId, action: 'auth.email_verified', targetType: account.domain, targetId: account.id,
      }, session);
    });
  } finally {
    await session.endSession();
  }
}
