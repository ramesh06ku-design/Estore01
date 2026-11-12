import { z } from 'zod';
import { env } from '../../config/env.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const addCartLineSchema = z.object({
  productId: objectId,
  variantId: objectId.optional(),
  quantity: z.number().int().min(1).max(env.MAX_CART_QUANTITY),
}).strict();

export const updateCartLineSchema = z.object({
  quantity: z.number().int().min(1).max(env.MAX_CART_QUANTITY),
}).strict();

export type AddCartLineInput = z.infer<typeof addCartLineSchema>;
