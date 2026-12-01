import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const cartLineSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant' },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: true, strict: 'throw' });

const cartSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  lines: { type: [cartLineSchema], default: [] },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

cartSchema.index({ shopId: 1, customerId: 1 }, { unique: true, name: 'unique_cart_per_shop_customer' });
cartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'cart_expiry_ttl' });

export type Cart = InferSchemaType<typeof cartSchema>;
export const CartModel = (models.Cart as Model<Cart> | undefined) ?? model<Cart>('Cart', cartSchema);
