import { z } from 'zod';
const slug = z.string().trim().toLowerCase().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const categoryWriteSchema = z.object({ name: z.string().trim().min(1).max(120), slug, description: z.string().max(2000).optional(), parentId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(), sortOrder: z.number().int().min(-10000).max(10000).default(0) }).strict();
export const categoryPatchSchema = categoryWriteSchema.partial().refine((v) => Object.keys(v).length > 0);
export const categoryListSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), cursor: z.string().regex(/^[a-f\d]{24}$/i).optional(), status: z.enum(['active', 'archived']).optional() });
