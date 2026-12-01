import { z } from 'zod';
import { dashboardRangeSchema } from '../dashboard/dashboard.validation.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const common = { from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(), sort: z.enum(['newest', 'oldest']).default('newest') };
function validateRange(value: { from?: string | undefined; to?: string | undefined }, context: z.RefinementCtx) { const parsed = dashboardRangeSchema.safeParse({ from: value.from, to: value.to, granularity: 'daily' }); if (!parsed.success) for (const issue of parsed.error.issues) context.addIssue({ code: 'custom', path: issue.path, message: issue.message }); }
export const reportListSchema = z.object(common).strict().superRefine(validateRange);
export const orderReportSchema = reportListSchema.extend({ status: z.enum(['pending_payment', 'payment_review', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'expired']).optional(), paymentStatus: z.enum(['unpaid', 'pending_review', 'paid', 'failed', 'refunded']).optional(), paymentMethod: z.enum(['cashfree_upi', 'direct_upi', 'razorpay']).optional() });
export const paymentReportSchema = reportListSchema.extend({ provider: z.enum(['cashfree', 'direct_upi', 'razorpay']).optional(), type: z.enum(['payment_success', 'payment_failure', 'manual_approval', 'manual_rejection']).optional() });
export const refundReportSchema = reportListSchema.extend({ provider: z.enum(['cashfree', 'direct_upi', 'razorpay']).optional(), type: z.enum(['requested', 'provider_pending', 'provider_failed', 'provider_succeeded', 'manual_succeeded']).optional() });
export const inventoryReportSchema = reportListSchema.extend({ reason: z.enum(['initial', 'restock', 'correction', 'damage', 'return', 'sale']).optional(), bucket: z.enum(['available', 'damaged', 'non_resellable']).optional() });
export const fulfillmentReportSchema = reportListSchema.extend({ direction: z.enum(['forward', 'reverse']).optional(), fulfillmentType: z.enum(['manual_delivery', 'store_pickup', 'shiprocket']).optional(), status: z.string().trim().max(40).optional() });
export const returnReportSchema = reportListSchema.extend({ status: z.string().trim().max(40).optional() });
export const productReportSchema = z.object({
  from: common.from, to: common.to, limit: common.limit,
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
  sort: z.enum(['quantity_desc', 'revenue_desc']).default('quantity_desc'),
}).strict().superRefine(validateRange);
export type ReportListInput = z.infer<typeof reportListSchema>;
export type ProductReportInput = z.infer<typeof productReportSchema>;
