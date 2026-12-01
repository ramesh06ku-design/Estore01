import { z } from 'zod';
const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{7,18}$/);
export const shopSettingsSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(), description: z.string().trim().max(2000).optional(),
  logoMediaId: objectId.nullable().optional(), bannerMediaId: objectId.nullable().optional(),
  contactEmail: z.string().trim().toLowerCase().email().max(254).optional(), contactPhone: phone.optional(),
  supportEmail: z.string().trim().toLowerCase().email().max(254).optional(), supportPhone: phone.optional(),
  businessAddress: z.object({ line1: z.string().trim().min(1).max(200), line2: z.string().trim().max(200).optional(), city: z.string().trim().min(1).max(100), state: z.string().trim().min(1).max(100), postalCode: z.string().regex(/^[1-9][0-9]{5}$/), countryCode: z.literal('IN') }).strict().optional(),
  storefrontVisible: z.boolean().optional(), maintenanceMode: z.boolean().optional(), maintenanceMessage: z.string().trim().max(500).optional(),
  policies: z.object({ privacy: z.string().trim().max(10000).optional(), terms: z.string().trim().max(10000).optional(), shipping: z.string().trim().max(10000).optional(), returns: z.string().trim().max(10000).optional() }).strict().optional(),
  currency: z.literal('INR').optional(), timezone: z.literal('Asia/Kolkata').optional(),
  checkoutPreferences: z.object({ orderNotesEnabled: z.boolean().optional(), customerSupportMessage: z.string().trim().max(500).optional() }).strict().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one setting is required' });
export type ShopSettingsInput = z.infer<typeof shopSettingsSchema>;
