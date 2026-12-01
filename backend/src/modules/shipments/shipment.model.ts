import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const shipmentStatuses = [
  'created', 'packed', 'dispatched', 'in_transit', 'delivery_failed', 'delivered',
  'rto_initiated', 'rto_received', 'ready_for_pickup', 'picked_up', 'pickup_failed',
] as const;

const addressSchema = new Schema({
  recipientName: { type: String, required: true, maxlength: 120 }, phone: { type: String, required: true, maxlength: 20 },
  line1: { type: String, required: true, maxlength: 200 }, line2: { type: String, maxlength: 200 },
  city: { type: String, required: true, maxlength: 100 }, state: { type: String, required: true, maxlength: 100 },
  postalCode: { type: String, required: true, maxlength: 12 }, countryCode: { type: String, required: true, maxlength: 2 },
}, { _id: false, strict: 'throw' });

const shipmentItemSchema = new Schema({
  orderLineId: { type: Schema.Types.ObjectId, required: true },
  productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant' },
  name: { type: String, required: true, maxlength: 200 },
  sku: { type: String, maxlength: 80 },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false, strict: 'throw' });

const packageSchema = new Schema({
  weightGrams: { type: Number, required: true, min: 1, max: 1_000_000 },
  lengthCm: { type: Number, required: true, min: 0.5, max: 1000 },
  breadthCm: { type: Number, required: true, min: 0.5, max: 1000 },
  heightCm: { type: Number, required: true, min: 0.5, max: 1000 },
}, { _id: false, strict: 'throw' });

const retrySchema = new Schema({
  attempts: { type: Number, required: true, min: 0, default: 0 },
  status: { type: String, enum: ['active', 'dead'], required: true, default: 'active' },
  nextAttemptAt: { type: Date }, lastAttemptAt: { type: Date },
  lastFailureCode: { type: String, maxlength: 100 }, lastFailureMessage: { type: String, maxlength: 500 },
}, { _id: false, strict: 'throw' });

const shipmentSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  direction: { type: String, enum: ['forward', 'reverse'], required: true, default: 'forward' },
  returnRequestId: { type: Schema.Types.ObjectId, ref: 'ReturnRequest' },
  fulfillmentType: { type: String, enum: ['manual_delivery', 'store_pickup', 'shiprocket'], required: true },
  status: { type: String, enum: shipmentStatuses, required: true, default: 'created' },
  carrierIdentifier: { type: String, enum: ['manual', 'store_pickup', 'shiprocket'], required: true },
  courierName: { type: String, maxlength: 120 },
  providerAccountReference: { type: String, maxlength: 120 },
  providerOrderId: { type: String, maxlength: 120 }, providerShipmentId: { type: String, maxlength: 120 },
  awbNumber: { type: String, maxlength: 120 }, pickupReference: { type: String, maxlength: 120 },
  deliveryAddress: { type: addressSchema, required: true },
  package: { type: packageSchema },
  items: { type: [shipmentItemSchema], required: true },
  courierChargePaise: { type: Number, min: 0 },
  lastTrackingEventAt: { type: Date }, nextReconciliationAt: { type: Date },
  retry: { type: retrySchema, required: true, default: () => ({}) },
  packedAt: { type: Date }, dispatchedAt: { type: Date }, deliveredAt: { type: Date },
  readyForPickupAt: { type: Date }, pickupCompletedAt: { type: Date },
  rtoInitiatedAt: { type: Date }, rtoReceivedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shipmentSchema.index({ shopId: 1, createdAt: -1, _id: -1 }, { name: 'shipments_by_shop' });
shipmentSchema.index({ shopId: 1, direction: 1, status: 1, createdAt: -1, _id: -1 }, { name: 'dashboard_shipment_operations' });
shipmentSchema.index({ shopId: 1, orderId: 1, createdAt: 1 }, { name: 'shipments_by_order' });
shipmentSchema.index({ shopId: 1, returnRequestId: 1, createdAt: 1 }, { name: 'reverse_shipments_by_return', partialFilterExpression: { returnRequestId: { $type: 'objectId' } } });
shipmentSchema.index({ shopId: 1, customerId: 1, orderId: 1 }, { name: 'customer_shipments' });
shipmentSchema.index({ carrierIdentifier: 1, providerAccountReference: 1, providerShipmentId: 1 }, { unique: true, name: 'unique_provider_account_shipment', partialFilterExpression: { providerShipmentId: { $type: 'string' } } });
shipmentSchema.index({ shopId: 1, carrierIdentifier: 1, awbNumber: 1 }, { unique: true, name: 'unique_tenant_carrier_awb', partialFilterExpression: { awbNumber: { $type: 'string' } } });
shipmentSchema.index({ carrierIdentifier: 1, awbNumber: 1 }, { unique: true, name: 'unique_shiprocket_webhook_awb', partialFilterExpression: { carrierIdentifier: 'shiprocket', awbNumber: { $type: 'string' } } });
shipmentSchema.index({ fulfillmentType: 1, 'retry.status': 1, nextReconciliationAt: 1, _id: 1 }, { name: 'shipment_reconciliation_queue' });

const trackingEventSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  shipmentId: { type: Schema.Types.ObjectId, required: true, ref: 'Shipment' },
  eventType: { type: String, enum: ['status', 'note'], required: true },
  status: { type: String, enum: shipmentStatuses },
  source: { type: String, enum: ['manual', 'shiprocket_webhook', 'shiprocket_reconciliation', 'system'], required: true },
  dedupeKey: { type: String, required: true, maxlength: 200 },
  carrierEventReference: { type: String, maxlength: 200 },
  occurredAt: { type: Date, required: true }, location: { type: String, maxlength: 200 },
  publicMessage: { type: String, maxlength: 500 }, internalNote: { type: String, maxlength: 1000, select: false },
  visibility: { type: String, enum: ['public', 'internal'], required: true },
  appliedToShipment: { type: Boolean, required: true, default: false },
  actorId: { type: Schema.Types.ObjectId }, actorRole: { type: String, maxlength: 40 },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
trackingEventSchema.index({ shopId: 1, shipmentId: 1, occurredAt: 1, _id: 1 }, { name: 'shipment_tracking_timeline' });
trackingEventSchema.index({ shipmentId: 1, dedupeKey: 1 }, { unique: true, name: 'unique_shipment_tracking_event' });

const webhookEventSchema = new Schema({
  provider: { type: String, enum: ['shiprocket'], required: true },
  eventKey: { type: String, required: true, maxlength: 128 }, rawHash: { type: String, required: true, maxlength: 128 },
  awbNumber: { type: String, required: true, maxlength: 120 }, providerStatusId: { type: Number }, providerStatus: { type: String, maxlength: 120 },
  occurredAt: { type: Date, required: true }, location: { type: String, maxlength: 200 },
  status: { type: String, enum: ['pending', 'processed', 'failed', 'dead'], required: true, default: 'pending' },
  attempts: { type: Number, required: true, min: 0, default: 0 }, nextAttemptAt: { type: Date }, processedAt: { type: Date },
  failureCode: { type: String, maxlength: 100 }, failureMessage: { type: String, maxlength: 500 },
}, { timestamps: true, strict: 'throw' });
webhookEventSchema.index({ provider: 1, eventKey: 1 }, { unique: true, name: 'unique_carrier_webhook_event' });
webhookEventSchema.index({ status: 1, nextAttemptAt: 1, _id: 1 }, { name: 'carrier_webhook_retry_queue' });

const fulfillmentSettingsSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  shiprocketEnabled: { type: Boolean, required: true, default: false },
  accountReference: { type: String, maxlength: 120 },
  pickupLocationName: { type: String, maxlength: 120 }, pickupPincode: { type: String, match: /^[1-9][0-9]{5}$/ },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
fulfillmentSettingsSchema.index({ shopId: 1 }, { unique: true, name: 'unique_fulfillment_settings_per_shop' });

export type Shipment = InferSchemaType<typeof shipmentSchema>;
export const ShipmentModel = (models.Shipment as Model<Shipment> | undefined) ?? model<Shipment>('Shipment', shipmentSchema);
export type ShipmentTrackingEvent = InferSchemaType<typeof trackingEventSchema>;
export const ShipmentTrackingEventModel = (models.ShipmentTrackingEvent as Model<ShipmentTrackingEvent> | undefined) ?? model<ShipmentTrackingEvent>('ShipmentTrackingEvent', trackingEventSchema);
export type CarrierWebhookEvent = InferSchemaType<typeof webhookEventSchema>;
export const CarrierWebhookEventModel = (models.CarrierWebhookEvent as Model<CarrierWebhookEvent> | undefined) ?? model<CarrierWebhookEvent>('CarrierWebhookEvent', webhookEventSchema);
export type ShopFulfillmentSettings = InferSchemaType<typeof fulfillmentSettingsSchema>;
export const ShopFulfillmentSettingsModel = (models.ShopFulfillmentSettings as Model<ShopFulfillmentSettings> | undefined) ?? model<ShopFulfillmentSettings>('ShopFulfillmentSettings', fulfillmentSettingsSchema);
