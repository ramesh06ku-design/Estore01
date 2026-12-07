import { z } from 'zod';

export const addressIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const customerProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(7).max(20).optional().or(z.literal('')),
}).strict();
export const savedAddressSchema = z.object({
  label: z.string().trim().min(1).max(40), recipientName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(7).max(20), line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(), city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100), postalCode: z.string().regex(/^\d{6}$/),
  countryCode: z.literal('IN').default('IN'), isDefault: z.boolean().default(false),
}).strict();
export type CustomerProfileInput = z.infer<typeof customerProfileSchema>;
export type SavedAddressInput = z.infer<typeof savedAddressSchema>;
