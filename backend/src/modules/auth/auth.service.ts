import { AppError } from '../../common/errors/app-error.js';
import mongoose from 'mongoose';
import { logger } from '../../config/logger.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import { customerRepository } from '../customers/customer.repository.js';
import { issueAccountActionToken } from './action-token.service.js';
import { findAccountByEmail, findAccountByPrincipal, updateAccountPassword, type AccountRecord } from './account.service.js';
import { authRepository } from './auth.repository.js';
import type { AuthDomain, AuthPrincipal } from './auth.types.js';
import { hashPassword, verifyPassword } from './password.js';
import { createAuthSession, revokeAllIdentitySessions, revokeSession } from './session.service.js';

const invalidCredentials = () => new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');

async function auditLoginFailure(domain: AuthDomain, audit: AuditContext): Promise<void> {
  await recordAuditEvent({
    ...audit, action: 'auth.login_failed', targetType: domain, metadata: { reason: 'invalid_credentials' },
  });
}

async function safelyIssue(account: AccountRecord, purpose: 'password_reset' | 'email_verification'): Promise<void> {
  try {
    await issueAccountActionToken(account, purpose);
  } catch (error) {
    logger.error({ err: error, purpose, accountId: account.id }, 'Email workflow delivery failed');
  }
}

export const authService = {
  async registerCustomer(shopId: string, input: { email: string; password: string; displayName: string }, audit: AuditContext) {
    const customer = await customerRepository.create(shopId, {
      emailNormalized: input.email,
      passwordHash: await hashPassword(input.password),
      displayName: input.displayName,
    });
    const account: AccountRecord = {
      id: customer.id, domain: 'customer', role: 'customer', shopId,
      email: customer.emailNormalized, displayName: customer.displayName,
    };
    await safelyIssue(account, 'email_verification');
    const tokens = await createAuthSession({ domain: 'customer', subjectId: customer.id, role: 'customer', shopId });
    await recordAuditEvent({
      ...audit, shopId, action: 'auth.customer_registered', targetType: 'customer', targetId: customer.id,
    });
    return {
      customer: { id: customer.id, email: customer.emailNormalized, displayName: customer.displayName, emailVerified: false },
      ...tokens,
    };
  },

  async loginCustomer(shopId: string, input: { email: string; password: string }, audit: AuditContext) {
    const customer = await customerRepository.findForAuthentication(shopId, input.email);
    const valid = await verifyPassword(input.password, customer?.passwordHash);
    if (!customer || !valid || customer.status !== 'active') {
      await auditLoginFailure('customer', audit);
      throw invalidCredentials();
    }
    await customerRepository.recordLogin(shopId, customer.id);
    const tokens = await createAuthSession({ domain: 'customer', subjectId: customer.id, role: 'customer', shopId });
    await recordAuditEvent({
      ...audit, shopId, action: 'auth.login_succeeded', targetType: 'customer', targetId: customer.id,
    });
    return {
      customer: {
        id: customer.id, email: customer.emailNormalized, displayName: customer.displayName,
        emailVerified: Boolean(customer.emailVerifiedAt),
      },
      ...tokens,
    };
  },

  async loginShopMember(shopId: string, input: { email: string; password: string }, audit: AuditContext) {
    const member = await authRepository.findShopMember(shopId, input.email);
    const valid = await verifyPassword(input.password, member?.passwordHash);
    if (!member || !valid || member.status !== 'active') {
      await auditLoginFailure('shop_member', audit);
      throw invalidCredentials();
    }
    await authRepository.recordShopMemberLogin(shopId, member.id);
    const tokens = await createAuthSession({ domain: 'shop_member', subjectId: member.id, role: member.role, shopId });
    await recordAuditEvent({
      ...audit, shopId, action: 'auth.login_succeeded', targetType: 'shop_member', targetId: member.id,
    });
    return {
      member: {
        id: member.id, email: member.emailNormalized, displayName: member.displayName,
        role: member.role, emailVerified: Boolean(member.emailVerifiedAt),
      },
      ...tokens,
    };
  },

  async loginPlatformAdmin(input: { email: string; password: string }, audit: AuditContext) {
    const admin = await authRepository.findPlatformAdmin(input.email);
    const valid = await verifyPassword(input.password, admin?.passwordHash);
    if (!admin || !valid || admin.status !== 'active') {
      await auditLoginFailure('platform', audit);
      throw invalidCredentials();
    }
    await authRepository.recordPlatformLogin(admin.id);
    const tokens = await createAuthSession({ domain: 'platform', subjectId: admin.id, role: 'super_admin' });
    await recordAuditEvent({
      ...audit, action: 'auth.login_succeeded', targetType: 'platform_admin', targetId: admin.id,
    });
    return {
      admin: {
        id: admin.id, email: admin.emailNormalized, displayName: admin.displayName,
        emailVerified: Boolean(admin.emailVerifiedAt),
      },
      ...tokens,
    };
  },

  async changePassword(principal: AuthPrincipal, currentPassword: string, newPassword: string, audit: AuditContext) {
    const account = await findAccountByPrincipal(principal);
    if (!await verifyPassword(currentPassword, account.passwordHash)) throw invalidCredentials();
    const passwordHash = await hashPassword(newPassword);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await updateAccountPassword(account, passwordHash, session);
        await revokeAllIdentitySessions({
          domain: account.domain, subjectId: account.id, shopId: account.shopId, reason: 'password_changed',
        }, session);
        await recordAuditEvent({
          ...audit, actor: principal, shopId: account.shopId,
          action: 'auth.password_changed', targetType: account.domain, targetId: account.id,
        }, session);
      });
    } finally {
      await session.endSession();
    }
  },

  async logout(principal: AuthPrincipal, audit: AuditContext) {
    await revokeSession(principal.sessionId, 'logout');
    await recordAuditEvent({ ...audit, actor: principal, action: 'auth.logout', targetType: 'auth_session', targetId: principal.sessionId });
  },

  async logoutAll(principal: AuthPrincipal, audit: AuditContext) {
    const account = await findAccountByPrincipal(principal);
    await revokeAllIdentitySessions({
      domain: account.domain, subjectId: account.id, shopId: account.shopId, reason: 'logout_all',
    });
    await recordAuditEvent({ ...audit, actor: principal, action: 'auth.logout_all', targetType: account.domain, targetId: account.id });
  },

  async requestAccountToken(domain: AuthDomain, email: string, shopId: string | undefined, purpose: 'password_reset' | 'email_verification') {
    const account = await findAccountByEmail(domain, email, shopId);
    if (account && (purpose !== 'email_verification' || !account.emailVerifiedAt)) await safelyIssue(account, purpose);
  },
};
