import { AppError } from '../../common/errors/app-error.js';
import type { ClientSession } from 'mongoose';
import { CustomerModel } from '../customers/customer.model.js';
import type { AuthDomain, AuthPrincipal, Role } from './auth.types.js';
import { PlatformAdminModel } from './platform-admin.model.js';
import { ShopMemberModel } from './shop-member.model.js';

export interface AccountRecord {
  id: string;
  domain: AuthDomain;
  role: Role;
  email: string;
  displayName: string;
  shopId?: string | undefined;
  passwordHash?: string | undefined;
  emailVerifiedAt?: Date | null | undefined;
}

export async function findAccountByEmail(domain: AuthDomain, email: string, shopId?: string): Promise<AccountRecord | null> {
  if (domain === 'platform') {
    const account = await PlatformAdminModel.findOne({ emailNormalized: email, status: 'active' }).select('+passwordHash').exec();
    return account ? {
      id: account.id, domain, role: 'super_admin', email: account.emailNormalized,
      displayName: account.displayName, passwordHash: account.passwordHash, emailVerifiedAt: account.emailVerifiedAt,
    } : null;
  }
  if (!shopId) return null;
  if (domain === 'customer') {
    const account = await CustomerModel.findOne({ shopId, emailNormalized: email, status: 'active' }).select('+passwordHash').exec();
    return account ? {
      id: account.id, domain, role: 'customer', shopId, email: account.emailNormalized,
      displayName: account.displayName, passwordHash: account.passwordHash, emailVerifiedAt: account.emailVerifiedAt,
    } : null;
  }
  const account = await ShopMemberModel.findOne({ shopId, emailNormalized: email, status: 'active' }).select('+passwordHash').exec();
  return account ? {
    id: account.id, domain, role: account.role, shopId, email: account.emailNormalized,
    displayName: account.displayName, passwordHash: account.passwordHash, emailVerifiedAt: account.emailVerifiedAt,
  } : null;
}

export async function findAccountByPrincipal(principal: AuthPrincipal): Promise<AccountRecord> {
  const domain: AuthDomain = principal.role === 'super_admin' ? 'platform' : principal.role === 'customer' ? 'customer' : 'shop_member';
  let account: AccountRecord | null = null;
  if (domain === 'platform') {
    const found = await PlatformAdminModel.findOne({ _id: principal.subject, status: 'active' }).select('+passwordHash').exec();
    if (found) account = {
      id: found.id, domain, role: 'super_admin', email: found.emailNormalized,
      displayName: found.displayName, passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
    };
  } else {
    if (principal.role === 'super_admin') throw new AppError(401, 'Account is inactive', 'ACCOUNT_INACTIVE');
    const shopId = principal.shopId;
    if (domain === 'customer') {
      const found = await CustomerModel.findOne({ _id: principal.subject, shopId, status: 'active' }).select('+passwordHash').exec();
      if (found) account = {
        id: found.id, domain, role: 'customer', shopId, email: found.emailNormalized,
        displayName: found.displayName, passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
      };
    } else {
      const found = await ShopMemberModel.findOne({ _id: principal.subject, shopId, status: 'active' }).select('+passwordHash').exec();
      if (found) account = {
        id: found.id, domain, role: found.role, shopId, email: found.emailNormalized,
        displayName: found.displayName, passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
      };
    }
  }
  if (!account || account.role !== principal.role) throw new AppError(401, 'Account is inactive', 'ACCOUNT_INACTIVE');
  return account;
}

export async function findAccountByReference(domain: AuthDomain, subjectId: string, shopId?: string): Promise<AccountRecord | null> {
  if (domain === 'platform') {
    const found = await PlatformAdminModel.findOne({ _id: subjectId, status: 'active' }).select('+passwordHash').exec();
    return found ? {
      id: found.id, domain, role: 'super_admin', email: found.emailNormalized, displayName: found.displayName,
      passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
    } : null;
  }
  if (!shopId) return null;
  if (domain === 'customer') {
    const found = await CustomerModel.findOne({ _id: subjectId, shopId, status: 'active' }).select('+passwordHash').exec();
    return found ? {
      id: found.id, domain, role: 'customer', shopId, email: found.emailNormalized, displayName: found.displayName,
      passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
    } : null;
  }
  const found = await ShopMemberModel.findOne({ _id: subjectId, shopId, status: 'active' }).select('+passwordHash').exec();
  return found ? {
    id: found.id, domain, role: found.role, shopId, email: found.emailNormalized, displayName: found.displayName,
    passwordHash: found.passwordHash, emailVerifiedAt: found.emailVerifiedAt,
  } : null;
}

export async function updateAccountPassword(account: AccountRecord, passwordHash: string, session?: ClientSession): Promise<void> {
  const update = { $set: { passwordHash, passwordChangedAt: new Date() } };
  if (account.domain === 'platform') await PlatformAdminModel.updateOne({ _id: account.id }, update).session(session ?? null).exec();
  else if (account.domain === 'customer') await CustomerModel.updateOne({ _id: account.id, shopId: account.shopId }, update).session(session ?? null).exec();
  else await ShopMemberModel.updateOne({ _id: account.id, shopId: account.shopId }, update).session(session ?? null).exec();
}

export async function markEmailVerified(account: AccountRecord, session?: ClientSession): Promise<void> {
  const update = { $set: { emailVerifiedAt: new Date() } };
  if (account.domain === 'platform') await PlatformAdminModel.updateOne({ _id: account.id }, update).session(session ?? null).exec();
  else if (account.domain === 'customer') await CustomerModel.updateOne({ _id: account.id, shopId: account.shopId }, update).session(session ?? null).exec();
  else await ShopMemberModel.updateOne({ _id: account.id, shopId: account.shopId }, update).session(session ?? null).exec();
}
