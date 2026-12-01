import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const orderStatuses = ['pending_payment', 'payment_review', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'expired'] as const;
export const paymentStatuses = ['unpaid', 'pending_review', 'paid', 'failed', 'refunded'] as const;

const addressSchema = new Schema({
  recipientName: { type: String, required: true, maxlength: 120 },
  phone: { type: String, required: true, maxlength: 20 },
  line1: { type: String, required: true, maxlength: 200 },
  line2: { type: String, maxlength: 200 },
  city: { type: String, required: true, maxlength: 100 },
  state: { type: String, required: true, maxlength: 100 },
  postalCode: { type: String, required: true, maxlength: 12 },
  countryCode: { type: String, required: true, maxlength: 2 },
}, { _id: false, strict: 'throw' });

const orderLineSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant' },
  inventoryItemId: { type: Schema.Types.ObjectId, required: true, ref: 'InventoryItem' },
  name: { type: String, required: true, maxlength: 200 },
  sku: { type: String, maxlength: 80 },
  optionValues: { type: Map, of: String, default: {} },
  quantity: { type: Number, required: true, min: 1 },
  unitPricePaise: { type: Number, required: true, min: 0 },
  lineTotalPaise: { type: Number, required: true, min: 0 },
  taxMetadata: { type: Map, of: String, default: {} },
}, { _id: true, strict: 'throw' });

const shippingSnapshotSchema = new Schema({
  method: { type: String, enum: ['delivery', 'store_pickup'], required: true },
  chargePaise: { type: Number, required: true, min: 0 },
  freeShippingApplied: { type: Boolean, required: true },
  pincode: { type: String, required: true, match: /^[1-9][0-9]{5}$/ },
  settingsId: { type: Schema.Types.ObjectId, ref: 'ShopShippingSettings' },
  configurationRevision: { type: Number, required: true, min: 0 },
  settingsUpdatedAt: { type: Date },
  zoneId: { type: Schema.Types.ObjectId, ref: 'ShippingZone' },
  zoneName: { type: String, maxlength: 120 },
  estimatedDeliveryDays: {
    type: new Schema({ min: { type: Number, required: true }, max: { type: Number, required: true } }, { _id: false, strict: 'throw' }),
  },
  estimatedReadyDays: { type: Number, min: 0, max: 30 },
}, { _id: false, strict: 'throw' });

const orderSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  orderNumber: { type: String, required: true, maxlength: 40 },
  status: { type: String, enum: orderStatuses, default: 'pending_payment', required: true },
  paymentStatus: { type: String, enum: paymentStatuses, default: 'unpaid', required: true },
  fulfillmentStatus: { type: String, enum: ['unfulfilled', 'processing', 'shipped', 'delivered', 'cancelled'], default: 'unfulfilled', required: true },
  paymentMethod: { type: String, enum: ['cashfree_upi', 'razorpay', 'direct_upi'], required: true },
  paymentAttemptReference: { type: String, maxlength: 120 },
  deliveryAddress: { type: addressSchema, required: true },
  shippingSnapshot: { type: shippingSnapshotSchema },
  lines: { type: [orderLineSchema], required: true },
  subtotalPaise: { type: Number, required: true, min: 0 },
  shippingPaise: { type: Number, required: true, min: 0 },
  discountPaise: { type: Number, required: true, min: 0, default: 0 },
  taxPaise: { type: Number, required: true, min: 0, default: 0 },
  totalPaise: { type: Number, required: true, min: 0 },
  fulfillmentRevision: { type: Number, required: true, min: 0, default: 0 },
  returnRevision: { type: Number, required: true, min: 0, default: 0 },
  reservationExpiresAt: { type: Date, required: true },
  cancelledAt: { type: Date },
  expiredAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

orderSchema.index({ shopId: 1, orderNumber: 1 }, { unique: true, name: 'unique_order_number_per_shop' });
orderSchema.index({ shopId: 1, customerId: 1, createdAt: -1, _id: -1 }, { name: 'customer_order_history' });
orderSchema.index({ shopId: 1, status: 1, createdAt: -1, _id: -1 }, { name: 'admin_orders_by_status' });
orderSchema.index({ shopId: 1, createdAt: -1, _id: -1 }, { name: 'admin_orders_by_date' });
orderSchema.index({ createdAt: -1, _id: -1 }, { name: 'platform_order_trends' });
orderSchema.index({ shopId: 1, paymentStatus: 1, fulfillmentStatus: 1, createdAt: -1, _id: -1 }, { name: 'dashboard_order_operations' });

const reservationSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  inventoryItemId: { type: Schema.Types.ObjectId, required: true, ref: 'InventoryItem' },
  productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant' },
  quantity: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['active', 'released', 'finalized'], default: 'active', required: true },
  expiresAt: { type: Date, required: true },
  releasedAt: { type: Date },
  finalizedAt: { type: Date },
}, { timestamps: true, strict: 'throw' });

reservationSchema.index({ shopId: 1, orderId: 1, inventoryItemId: 1 }, { unique: true, name: 'unique_order_inventory_reservation' });
reservationSchema.index({ status: 1, expiresAt: 1, _id: 1 }, { name: 'reservation_expiry_worker' });
reservationSchema.index({ shopId: 1, customerId: 1, orderId: 1 }, { name: 'reservation_ownership' });

const historySchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  fromStatus: { type: String, enum: orderStatuses },
  toStatus: { type: String, enum: orderStatuses, required: true },
  actorId: { type: Schema.Types.ObjectId },
  actorRole: { type: String, required: true },
  note: { type: String, maxlength: 1000 },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
historySchema.index({ shopId: 1, orderId: 1, createdAt: 1 }, { name: 'order_status_timeline' });

const idempotencySchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  key: { type: String, required: true, maxlength: 128 },
  requestHash: { type: String, required: true },
  orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, strict: 'throw' });
idempotencySchema.index({ shopId: 1, customerId: 1, key: 1 }, { unique: true, name: 'unique_checkout_idempotency_key' });
idempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'idempotency_expiry_ttl' });

export type Order = InferSchemaType<typeof orderSchema>;
export const OrderModel = (models.Order as Model<Order> | undefined) ?? model<Order>('Order', orderSchema);
export type OrderReservation = InferSchemaType<typeof reservationSchema>;
export const OrderReservationModel = (models.OrderReservation as Model<OrderReservation> | undefined) ?? model<OrderReservation>('OrderReservation', reservationSchema);
export type OrderStatusHistory = InferSchemaType<typeof historySchema>;
export const OrderStatusHistoryModel = (models.OrderStatusHistory as Model<OrderStatusHistory> | undefined) ?? model<OrderStatusHistory>('OrderStatusHistory', historySchema);
export type IdempotencyRecord = InferSchemaType<typeof idempotencySchema>;
export const IdempotencyRecordModel = (models.IdempotencyRecord as Model<IdempotencyRecord> | undefined) ?? model<IdempotencyRecord>('IdempotencyRecord', idempotencySchema);
