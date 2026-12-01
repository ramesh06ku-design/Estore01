import { z } from 'zod';

const moneyPaise = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const indianPincodeSchema = z.string().trim().regex(/^[1-9][0-9]{5}$/, 'A valid six-digit Indian pincode is required');
const pincodeList = z.array(indianPincodeSchema).max(10_000).refine(
  (values) => new Set(values).size === values.length,
  { message: 'Pincodes must not contain duplicates' },
);
const deliveryEstimateSchema = z.object({
  minDays: z.number().int().min(0).max(90),
  maxDays: z.number().int().min(0).max(90),
}).strict().refine((value) => value.minDays <= value.maxDays, { message: 'minDays cannot exceed maxDays' });

export const shippingSettingsInputSchema = z.object({
  shippingEnabled: z.boolean(),
  defaultShippingChargePaise: moneyPaise,
  freeShippingThresholdPaise: moneyPaise.optional(),
  minimumOrderValuePaise: moneyPaise.optional(),
  supportedPincodes: pincodeList.default([]),
  excludedPincodes: pincodeList.default([]),
  defaultDeliveryEstimate: deliveryEstimateSchema.optional(),
  storePickup: z.object({
    enabled: z.boolean(),
    chargePaise: moneyPaise,
    estimatedReadyDays: z.number().int().min(0).max(30).optional(),
  }).strict(),
}).strict().superRefine((value, context) => {
  const excluded = new Set(value.excludedPincodes);
  for (const pincode of value.supportedPincodes) {
    if (excluded.has(pincode)) {
      context.addIssue({ code: 'custom', path: ['supportedPincodes'], message: `Pincode ${pincode} cannot be both supported and excluded` });
    }
  }
});

export const shippingZoneCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  pincodes: pincodeList.min(1),
  shippingChargePaise: moneyPaise,
  deliveryEstimate: deliveryEstimateSchema.optional(),
}).strict();

export const shippingZoneUpdateSchema = shippingZoneCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const shippingZoneIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const shippingQuoteInputSchema = z.object({
  deliveryAddress: z.object({
    recipientName: z.string().trim().min(1).max(120),
    phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/),
    line1: z.string().trim().min(1).max(200),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100),
    postalCode: indianPincodeSchema,
    countryCode: z.literal('IN').default('IN'),
  }).strict(),
}).strict();

export type ShippingSettingsInput = z.infer<typeof shippingSettingsInputSchema>;
export type ShippingZoneCreateInput = z.infer<typeof shippingZoneCreateSchema>;
export type ShippingZoneUpdateInput = z.infer<typeof shippingZoneUpdateSchema>;
export type ShippingQuoteInput = z.infer<typeof shippingQuoteInputSchema>;
