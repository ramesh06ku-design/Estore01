import { z } from 'zod';
import { dashboardRangeSchema } from '../dashboard/dashboard.validation.js';


const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const platformShopIdSchema = objectId;
export const platformShopListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  status: z.enum(['pending', 'active', 'rejected', 'suspended', 'deletion_requested', 'deleting', 'deleted']).optional(),
  planCode: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/).optional(), search: z.string().trim().min(2).max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict().superRefine((value, context) => { const result = dashboardRangeSchema.safeParse({ from: value.from, to: value.to, granularity: 'daily' }); if (!result.success) for (const issue of result.error.issues) context.addIssue({ code: 'custom', path: issue.path, message: issue.message }); });
export const platformPageSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional() }).strict();
export const platformShopStatusSchema = z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().min(3).max(500).optional() }).strict().superRefine((value, context) => { if (value.status === 'suspended' && !value.reason) context.addIssue({ code: 'custom', path: ['reason'], message: 'Suspension reason is required' }); });
export const platformMemberStatusSchema = z.object({ status: z.enum(['active', 'disabled']), reason: z.string().trim().min(3).max(500) }).strict();
export const platformMemberPasswordSchema = z.object({
  password: z.string().min(12).max(128),
}).strict();
export { dashboardRangeSchema as platformTrendSchema };
export type PlatformShopListInput = z.infer<typeof platformShopListSchema>;
