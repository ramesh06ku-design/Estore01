import { z } from 'zod';
import { orderStatuses } from './order.model.js';
import { indianPincodeSchema } from '../shipping/shipping.validation.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const orderIdSchema = objectId;
export const addressSchema = z.object({
  recipientName: z.string().trim().min(1).max(120), phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/),
  line1: z.string().trim().min(1).max(200), line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100), state: z.string().trim().min(1).max(100),
  postalCode: indianPincodeSchema, countryCode: z.literal('IN').default('IN'),
}).strict();
export const checkoutSchema = z.object({
  deliveryAddress: addressSchema,
  shippingMethod: z.enum(['delivery', 'store_pickup']).default('delivery'),
  paymentMethod: z.enum(['cashfree_upi', 'razorpay', 'direct_upi']),
}).strict();
export const orderListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  status: z.enum(orderStatuses).optional(), customerId: objectId.optional(),
  search: z.string().trim().min(2).max(40).optional(),
  from: z.coerce.date().optional(), to: z.coerce.date().optional(),
}).strict().refine((value) => !value.from || !value.to || value.from <= value.to, { message: 'Invalid date range' });
export const adminTransitionSchema = z.object({ status: z.enum(['processing', 'shipped', 'delivered', 'cancelled']), note: z.string().trim().max(1000).optional() }).strict();
export const orderNoteSchema = z.object({ note: z.string().trim().min(1).max(1000) }).strict();
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type OrderListInput = z.infer<typeof orderListSchema>;
