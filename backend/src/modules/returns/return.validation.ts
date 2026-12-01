import { z } from 'zod';
import { returnStatuses } from './return.model.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const evidence = z.object({ reference: z.string().trim().min(1).max(500), kind: z.enum(['image', 'video', 'document', 'other']) }).strict();
export const returnIdSchema = objectId;
export const returnSettingsSchema = z.object({
  enabled: z.boolean().optional(), returnWindowDays: z.number().int().min(1).max(365).optional(),
  requireApproval: z.boolean().optional(), gatewayRefundsEnabled: z.boolean().optional(), reversePickupEnabled: z.boolean().optional(),
  policyText: z.string().trim().max(10000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one setting is required' });
export const createReturnSchema = z.object({
  orderId: objectId, reason: z.string().trim().min(2).max(120), description: z.string().trim().max(2000).optional(),
  evidence: z.array(evidence).max(10).default([]),
  items: z.array(z.object({ orderLineId: objectId, quantity: z.number().int().min(1).max(999) }).strict()).min(1).max(100),
}).strict().superRefine((value, context) => {
  const seen = new Set<string>();
  for (const [index, item] of value.items.entries()) {
    if (seen.has(item.orderLineId)) context.addIssue({ code: 'custom', path: ['items', index, 'orderLineId'], message: 'Duplicate order line' });
    seen.add(item.orderLineId);
  }
});
export const addEvidenceSchema = z.object({ evidence }).strict();
export const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']), reason: z.string().trim().min(2).max(500), notes: z.string().trim().max(2000).optional(),
}).strict();
export const transitionReturnSchema = z.object({ status: z.enum(returnStatuses), note: z.string().trim().max(1000).optional() }).strict();
export const inspectionSchema = z.object({
  items: z.array(z.object({
    returnItemId: objectId, condition: z.enum(['resellable', 'damaged', 'missing_parts', 'rejected']),
    disposition: z.enum(['restock', 'damaged_stock', 'non_resellable', 'return_to_customer']),
    quantity: z.number().int().min(1).max(999), notes: z.string().trim().max(2000).optional(), evidence: z.array(evidence).max(10).default([]),
  }).strict()).min(1).max(100),
}).strict();
export const reverseShipmentSchema = z.object({
  fulfillmentType: z.enum(['manual_delivery', 'shiprocket']), courierName: z.string().trim().min(1).max(120).optional(),
  awbNumber: z.string().trim().min(1).max(120).optional(), pickupReference: z.string().trim().min(1).max(120).optional(),
}).strict().superRefine((value, context) => {
  if (value.fulfillmentType === 'manual_delivery' && !value.courierName) context.addIssue({ code: 'custom', path: ['courierName'], message: 'Courier name is required' });
});
export const returnListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(), status: z.enum(returnStatuses).optional(),
}).strict();
export type ReturnSettingsInput = z.infer<typeof returnSettingsSchema>;
export type CreateReturnInput = z.infer<typeof createReturnSchema>;
export type DecisionInput = z.infer<typeof decisionSchema>;
export type InspectionInput = z.infer<typeof inspectionSchema>;
export type ReverseShipmentInput = z.infer<typeof reverseShipmentSchema>;
export type ReturnListInput = z.infer<typeof returnListSchema>;
