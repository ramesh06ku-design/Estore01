import { z } from 'zod';
import { paymentMethods } from './payment.model.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const upiId = z.string().trim().toLowerCase().min(5).max(320).regex(/^[a-z0-9._-]+@[a-z0-9.-]+$/i);
export const paymentIdSchema = objectId;
export const paymentSettingsSchema = z.object({
  directUpiEnabled: z.boolean().optional(), directUpiId: upiId.optional(),
  directUpiPayeeName: z.string().trim().min(1).max(120).optional(),
  cashfreeUpiEnabled: z.boolean().optional(), razorpayEnabled: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one setting is required' });
export const initiatePaymentSchema = z.object({ method: z.enum(paymentMethods) }).strict();
export const proofSubmissionSchema = z.object({
  utr: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{6,50}$/).optional(),
  screenshot: z.object({
    uploadToken: z.string().min(20).max(200), contentBase64: z.string().max(15_000_000).optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/gif', 'image/webp']).optional(),
  }).strict().optional(),
}).strict().refine((value) => Boolean(value.utr || value.screenshot), { message: 'UTR or screenshot evidence is required' });
export const approveManualSchema = z.object({
  bankReceiptChecked: z.literal(true), verifiedAmountPaise: z.number().int().min(0).max(1_000_000_000),
  verifiedRecipient: upiId, notes: z.string().trim().min(1).max(1000),
}).strict();
export const rejectManualSchema = z.object({ notes: z.string().trim().min(1).max(1000) }).strict();
export const resolveExceptionSchema = z.object({ note: z.string().trim().min(1).max(1000) }).strict();
export const paymentListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  status: z.enum(['initiating', 'pending', 'requires_review', 'succeeded', 'failed', 'rejected', 'manual_resolution']).optional(),
}).strict();
export type PaymentSettingsInput = z.infer<typeof paymentSettingsSchema>;
export type ProofSubmissionInput = z.infer<typeof proofSubmissionSchema>;
export type ApproveManualInput = z.infer<typeof approveManualSchema>;
