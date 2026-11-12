import { z } from 'zod';
import { reservedSubdomains, shopSlugSchema } from '../tenants/tenant.validation.js';

export const createShopSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: shopSlugSchema.transform((value) => value.toLowerCase()).refine(
    (value) => !reservedSubdomains.has(value),
    'This subdomain is reserved',
  ),
  status: z.enum(['pending', 'active']).default('pending'),
  owner: z.object({
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(12).max(128),
    displayName: z.string().trim().min(1).max(120),
  }).strict(),
}).strict();

export const listShopsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  status: z.enum(['pending', 'active', 'rejected', 'suspended', 'deletion_requested', 'deleting', 'deleted']).optional(),
  search: z.string().trim().min(2).max(100).optional(),
});

export const shopStatusReasonSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();
export const optionalShopStatusReasonSchema = z.object({ reason: z.string().trim().min(3).max(500).optional() }).strict();
