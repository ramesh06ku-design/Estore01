import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import type { AuthPrincipal } from './auth.types.js';

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const issuer = 'estore-website-api';
const audience = 'estore-website';

const claimsSchema = z.discriminatedUnion('role', [
  z.object({ sub: z.string().min(1), role: z.literal('super_admin'), sessionId: z.string().min(1) }),
  z.object({
    sub: z.string().min(1),
    role: z.enum(['shop_owner', 'shop_admin', 'customer']),
    shopId: z.string().min(1),
    sessionId: z.string().min(1),
  }),
]);

export async function signAccessToken(principal: AuthPrincipal): Promise<string> {
  const payload = principal.role === 'super_admin'
    ? { role: principal.role, sessionId: principal.sessionId }
    : { role: principal.role, shopId: principal.shopId, sessionId: principal.sessionId };

  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(principal.subject)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_TTL)
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<AuthPrincipal> {
  const { payload } = await jwtVerify(token, secret, { issuer, audience, algorithms: ['HS256'] });
  const claims = claimsSchema.parse(payload);
  if (claims.role === 'super_admin') return { subject: claims.sub, role: claims.role, sessionId: claims.sessionId };
  return { subject: claims.sub, role: claims.role, shopId: claims.shopId, sessionId: claims.sessionId };
}
