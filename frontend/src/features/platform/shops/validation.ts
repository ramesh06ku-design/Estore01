import { z } from 'zod';

const reserved = new Set(['www', 'api', 'admin', 'platform', 'app', 'mail', 'support', 'static', 'assets']);

export const createShopFormSchema = z.object({
  name: z.string().trim().min(2, 'Shop name must be at least 2 characters').max(160),
  slug: z.string().trim().toLowerCase()
    .min(2, 'Subdomain must be at least 2 characters')
    .max(63, 'Subdomain must be 63 characters or fewer')
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Use lowercase letters, numbers and internal hyphens only')
    .refine((value) => !reserved.has(value), 'This subdomain is reserved'),
  status: z.enum(['pending', 'active']),
  owner: z.object({
    displayName: z.string().trim().min(1, 'Owner name is required').max(120),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
    password: z.string().min(12, 'Password must be at least 12 characters').max(128),
  }),
});

export type CreateShopFormValues = z.infer<typeof createShopFormSchema>;
