import type { AuthPrincipal } from '../modules/auth/auth.types.js';
import type { TenantContext } from '../modules/tenants/tenant.types.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthPrincipal;
      tenant?: TenantContext;
      rawBody?: Buffer;
    }
  }
}

export {};
