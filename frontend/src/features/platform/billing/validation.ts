import { z } from 'zod';
import { rupeesToPaise } from '@/features/platform/subscriptions/financial';
export const confirmPaymentSchema = z.object({ method: z.enum(['manual_bank', 'manual_upi']), reference: z.string().trim().min(3).max(120), amountRupees: z.string().trim().min(1).refine((value) => { try { return rupeesToPaise(value) > 0; } catch { return false; } }, 'Enter a valid positive INR amount'), evidenceNote: z.string().trim().min(5).max(1000) });
export type ConfirmPaymentValues = z.infer<typeof confirmPaymentSchema>;
