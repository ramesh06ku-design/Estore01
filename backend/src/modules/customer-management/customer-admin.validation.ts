import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const customerIdSchema = objectId;
export const customerDirectorySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  status: z.enum(['active', 'disabled']).optional(), search: z.string().trim().min(2).max(120).optional(),
  sort: z.enum(['newest', 'oldest', 'name_asc', 'name_desc']).default('newest'),
}).strict();
export const customerHistorySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional() }).strict();
export const customerStatusSchema = z.object({ status: z.enum(['active', 'disabled']), reason: z.string().trim().min(2).max(500) }).strict();
export type CustomerDirectoryInput = z.infer<typeof customerDirectorySchema>;
export type CustomerHistoryInput = z.infer<typeof customerHistorySchema>;
