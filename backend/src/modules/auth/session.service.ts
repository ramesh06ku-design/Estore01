import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { generateOpaqueToken, hashOpaqueToken } from '../../common/security/opaque-token.js';
import { env } from '../../config/env.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { AuthSessionModel } from './auth-session.model.js';
import type { AuthDomain, AuthPrincipal, Role } from './auth.types.js';
import { signAccessToken } from './token.js';

function sessionPrincipal(session: { _id: unknown; subjectId: unknown; role: Role; shopId?: unknown }): AuthPrincipal {
  const common = { subject: String(session.subjectId), sessionId: String(session._id) };
  if (session.role === 'super_admin') return { ...common, role: 'super_admin' };
  if (!session.shopId) throw new AppError(401, 'Invalid session', 'INVALID_SESSION');
  return { ...common, role: session.role, shopId: String(session.shopId) };
}

function domainForPrincipal(principal: AuthPrincipal): AuthDomain {
  if (principal.role === 'super_admin') return 'platform';
  return principal.role === 'customer' ? 'customer' : 'shop_member';
}

export async function createAuthSession(input: {
  domain: AuthDomain;
  subjectId: string;
  role: Role;
  shopId?: string | undefined;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const refreshToken = generateOpaqueToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  const session = await AuthSessionModel.create({
    familyId: randomUUID(),
    domain: input.domain,
    subjectId: input.subjectId,
    shopId: input.shopId,
    role: input.role,
    currentTokenHash: hashOpaqueToken(refreshToken),
    expiresAt,
    lastUsedAt: now,
  });
  const accessToken = await signAccessToken(sessionPrincipal(session));
  return { accessToken, refreshToken };
}

export async function rotateRefreshToken(
  rawToken: string,
  expected: { domain: AuthDomain; shopId?: string | undefined },
  audit: AuditContext,
): Promise<{ accessToken: string; refreshToken: string }> {
  const tokenHash = hashOpaqueToken(rawToken);
  const session = await AuthSessionModel.findOne({
    $or: [{ currentTokenHash: tokenHash }, { previousTokenHashes: tokenHash }],
  }).select('+currentTokenHash +previousTokenHashes').exec();

  if (!session || session.domain !== expected.domain || (expected.shopId && String(session.shopId) !== expected.shopId)) {
    throw new AppError(401, 'Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }
  const wasConsumed = session.previousTokenHashes.includes(tokenHash);
  if (wasConsumed) {
    if (!session.revokedAt) {
      session.revokedAt = new Date();
      session.revocationReason = 'refresh_token_reuse';
      await session.save();
    }
    await recordAuditEvent({ ...audit, action: 'auth.refresh_token_reuse', targetType: 'auth_session', targetId: session.id });
    throw new AppError(401, 'Refresh token reuse detected; session revoked', 'REFRESH_TOKEN_REUSED');
  }
  if (session.revokedAt || session.expiresAt <= new Date()) {
    throw new AppError(401, 'Refresh session expired or revoked', 'REFRESH_SESSION_REVOKED');
  }

  const nextRefreshToken = generateOpaqueToken();
  const nextHash = hashOpaqueToken(nextRefreshToken);
  const updated = await AuthSessionModel.findOneAndUpdate(
    { _id: session._id, currentTokenHash: tokenHash, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    {
      $set: { currentTokenHash: nextHash, lastUsedAt: new Date() },
      $push: { previousTokenHashes: { $each: [tokenHash], $slice: -5000 } },
    },
    { new: true },
  ).exec();
  if (!updated) return rotateRefreshToken(rawToken, expected, audit);
  return { accessToken: await signAccessToken(sessionPrincipal(updated)), refreshToken: nextRefreshToken };
}

export async function assertActiveSession(principal: AuthPrincipal): Promise<void> {
  const session = await AuthSessionModel.findOne({
    _id: principal.sessionId,
    subjectId: principal.subject,
    domain: domainForPrincipal(principal),
    role: principal.role,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
    ...(principal.role === 'super_admin' ? {} : { shopId: principal.shopId }),
  }).select('_id').lean().exec();
  if (!session) throw new AppError(401, 'Session is expired or revoked', 'SESSION_REVOKED');
}

export async function revokeSession(sessionId: string, reason: string): Promise<void> {
  await AuthSessionModel.updateOne(
    { _id: sessionId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date(), revocationReason: reason } },
  ).exec();
}

export async function revokeAllIdentitySessions(input: {
  domain: AuthDomain;
  subjectId: string;
  shopId?: string | undefined;
  reason: string;
}, session?: ClientSession): Promise<void> {
  await AuthSessionModel.updateMany(
    {
      domain: input.domain,
      subjectId: input.subjectId,
      ...(input.shopId ? { shopId: input.shopId } : {}),
      revokedAt: { $exists: false },
    },
    { $set: { revokedAt: new Date(), revocationReason: input.reason } },
  ).session(session ?? null).exec();
}
