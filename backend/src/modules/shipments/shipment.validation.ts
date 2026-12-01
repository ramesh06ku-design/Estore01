import { z } from 'zod';
import { shipmentStatuses } from './shipment.model.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const itemSchema = z.object({ orderLineId: objectId, quantity: z.number().int().min(1).max(999) }).strict();
const packageSchema = z.object({
  weightGrams: z.number().int().min(1).max(1_000_000),
  lengthCm: z.number().min(0.5).max(1000), breadthCm: z.number().min(0.5).max(1000), heightCm: z.number().min(0.5).max(1000),
}).strict();

export const createShipmentSchema = z.object({
  orderId: objectId,
  fulfillmentType: z.enum(['manual_delivery', 'store_pickup', 'shiprocket']),
  items: z.array(itemSchema).min(1).max(100).refine((items) => new Set(items.map((item) => item.orderLineId)).size === items.length, { message: 'Order lines cannot be repeated' }),
  courierName: z.string().trim().min(1).max(120).optional(),
  awbNumber: z.string().trim().min(1).max(120).optional(),
  package: packageSchema.optional(),
  courierChargePaise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
}).strict().superRefine((value, context) => {
  if (value.fulfillmentType === 'manual_delivery' && !value.courierName) context.addIssue({ code: 'custom', path: ['courierName'], message: 'Courier name is required for manual delivery' });
  if (value.fulfillmentType === 'shiprocket' && !value.package) context.addIssue({ code: 'custom', path: ['package'], message: 'Package details are required for Shiprocket' });
});

export const shipmentIdSchema = objectId;
export const shipmentStatusInputSchema = z.object({
  status: z.enum(shipmentStatuses),
  occurredAt: z.coerce.date().optional(),
  location: z.string().trim().max(200).optional(), publicMessage: z.string().trim().max(500).optional(),
}).strict();
export const trackingEventInputSchema = z.object({
  status: z.enum(shipmentStatuses), occurredAt: z.coerce.date(),
  carrierEventReference: z.string().trim().min(1).max(200).optional(),
  location: z.string().trim().max(200).optional(), publicMessage: z.string().trim().max(500).optional(),
}).strict();
export const shipmentNoteSchema = z.object({ note: z.string().trim().min(1).max(1000) }).strict();
export const carrierActionSchema = z.object({
  action: z.enum(['check_serviceability', 'create_provider_order', 'assign_awb', 'schedule_pickup', 'refresh_tracking']),
  courierId: z.number().int().positive().optional(),
  confirmLiveOperation: z.literal(true).optional(),
}).strict();
export const fulfillmentSettingsSchema = z.object({
  shiprocketEnabled: z.boolean(), accountReference: z.string().trim().max(120).optional(),
  pickupLocationName: z.string().trim().min(1).max(120).optional(),
  pickupPincode: z.string().regex(/^[1-9][0-9]{5}$/).optional(),
}).strict().superRefine((value, context) => {
  if (value.shiprocketEnabled && (!value.accountReference || !value.pickupLocationName || !value.pickupPincode)) {
    context.addIssue({ code: 'custom', message: 'Account reference, pickup location and pickup pincode are required when Shiprocket is enabled' });
  }
});
export const shipmentListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  orderId: objectId.optional(), status: z.enum(shipmentStatuses).optional(),
}).strict();

export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type ShipmentStatusInput = z.infer<typeof shipmentStatusInputSchema>;
export type TrackingEventInput = z.infer<typeof trackingEventInputSchema>;
export type CarrierActionInput = z.infer<typeof carrierActionSchema>;
export type FulfillmentSettingsInput = z.infer<typeof fulfillmentSettingsSchema>;
export type ShipmentListInput = z.infer<typeof shipmentListSchema>;
