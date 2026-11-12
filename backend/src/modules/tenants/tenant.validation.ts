import { z } from 'zod';
export const shopSlugSchema = z.string().min(2).max(63).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/);
export const reservedSubdomains = new Set([
  'www', 'api', 'admin', 'app', 'auth', 'billing', 'cdn', 'mail', 'static', 'status', 'superadmin', 'support',
]);
