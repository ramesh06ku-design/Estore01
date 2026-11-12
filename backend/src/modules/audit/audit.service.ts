import type { ClientSession } from 'mongoose';
import { AuditEventModel } from './audit.model.js';
import type { AuthPrincipal } from '../auth/auth.types.js';

export interface AuditContext {
  requestId: string;
  actor?: AuthPrincipal | undefined;
  shopId?: string | undefined;
}

function actorDomain(actor?: AuthPrincipal): 'platform' | 'shop_member' | 'customer' | 'system' {
  if (!actor) return 'system';
  if (actor.role === 'super_admin') return 'platform';
  return actor.role === 'customer' ? 'customer' : 'shop_member';
}

export async function recordAuditEvent(input: AuditContext & {
  action: string;
  targetType: string;
  targetId?: string | undefined;
  metadata?: Record<string, string | number | boolean | null> | undefined;
}, session?: ClientSession): Promise<void> {
  const event = {
    actorId: input.actor?.subject,
    actorRole: input.actor?.role ?? 'anonymous',
    actorDomain: actorDomain(input.actor),
    shopId: input.shopId ?? (input.actor?.role !== 'super_admin' ? input.actor?.shopId : undefined),
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    requestId: input.requestId,
    metadata: input.metadata,
  };
  await AuditEventModel.create([event], session ? { session } : undefined);
}
