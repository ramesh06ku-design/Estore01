import { z } from 'zod';
import { rupeesToPaise } from './financial';
import type { PlanWriteInput } from './types';

const count = z.string().trim().regex(/^\d+$/, 'Enter a whole number').refine((value) => Number.isSafeInteger(Number(value)), 'Value is too large');
const money = z.string().trim().min(1, 'Price is required').superRefine((value, context) => { try { rupeesToPaise(value); } catch (error) { context.addIssue({ code: 'custom', message: error instanceof Error ? error.message : 'Invalid price' }); } });
export const planFormSchema = z.object({
  code: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,40}$/, 'Use 2–40 lowercase letters, numbers, underscores or hyphens'),
  name: z.string().trim().min(2).max(120), description: z.string().trim().max(2000),
  billingInterval: z.enum(['none', 'monthly', 'annual']), priceRupees: money,
  publishedProducts: count, imagesPerProduct: count, variantsPerProduct: count,
  productVideo: z.boolean(), advancedReporting: z.boolean(), premiumThemes: z.boolean(), csvImportExport: z.boolean(),
}).superRefine((value, context) => { if (value.billingInterval === 'none' && rupeesToPaise(value.priceRupees) !== 0) context.addIssue({ code: 'custom', path: ['priceRupees'], message: 'A non-billing plan must have a zero price' }); });
export type PlanFormValues = z.infer<typeof planFormSchema>;
export function toPlanInput(value: PlanFormValues, includeCode: boolean): PlanWriteInput {
  return { ...(includeCode ? { code: value.code } : {}), name: value.name.trim(), ...(value.description.trim() ? { description: value.description.trim() } : {}), billingInterval: value.billingInterval, pricePaise: rupeesToPaise(value.priceRupees), limits: { publishedProducts: Number(value.publishedProducts), imagesPerProduct: Number(value.imagesPerProduct), variantsPerProduct: Number(value.variantsPerProduct) }, features: { productVideo: value.productVideo, advancedReporting: value.advancedReporting, premiumThemes: value.premiumThemes, csvImportExport: value.csvImportExport } };
}
export const assignSubscriptionSchema = z.object({ shopId: z.string().regex(/^[a-f\d]{24}$/i, 'Select a shop'), planVersionId: z.string().regex(/^[a-f\d]{24}$/i, 'Select a published plan'), startsAt: z.string().min(1, 'Start date is required'), renewsAt: z.string() }).superRefine((value, context) => { if (value.renewsAt && value.renewsAt <= value.startsAt) context.addIssue({ code: 'custom', path: ['renewsAt'], message: 'Renewal must be after the start' }); });
export type AssignSubscriptionValues = z.infer<typeof assignSubscriptionSchema>;
