import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const refundIdSchema = objectId;
export const initiateRefundSchema = z.object({
  amountPaise: z.number().int().min(1).max(1_000_000_000), idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
}).strict();
export const manualRefundSchema = z.object({
  amountPaise: z.number().int().min(1).max(1_000_000_000), idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
  reference: z.string().trim().min(6).max(100), evidenceReference: z.string().trim().min(1).max(500),
  bankReceiptChecked: z.literal(true), notes: z.string().trim().min(2).max(1000),
}).strict();
export const refundListSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional() }).strict();
export const resolveRefundExceptionSchema = z.object({ note: z.string().trim().min(2).max(1000) }).strict();
export type InitiateRefundInput = z.infer<typeof initiateRefundSchema>;
export type ManualRefundInput = z.infer<typeof manualRefundSchema>;
