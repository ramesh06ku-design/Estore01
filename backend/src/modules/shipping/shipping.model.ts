import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const storePickupSchema = new Schema({
  enabled: { type: Boolean, required: true, default: false },
  chargePaise: { type: Number, required: true, min: 0, default: 0 },
  estimatedReadyDays: { type: Number, min: 0, max: 30 },
}, { _id: false, strict: 'throw' });

const defaultDeliveryEstimateSchema = new Schema({
  minDays: { type: Number, required: true, min: 0, max: 90 },
  maxDays: { type: Number, required: true, min: 0, max: 90 },
}, { _id: false, strict: 'throw' });

const shippingSettingsSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  shippingEnabled: { type: Boolean, required: true, default: true },
  defaultShippingChargePaise: { type: Number, required: true, min: 0, default: 0 },
  freeShippingThresholdPaise: { type: Number, min: 0 },
  minimumOrderValuePaise: { type: Number, min: 0 },
  supportedPincodes: { type: [String], default: [] },
  excludedPincodes: { type: [String], default: [] },
  defaultDeliveryEstimate: { type: defaultDeliveryEstimateSchema },
  storePickup: { type: storePickupSchema, required: true, default: () => ({}) },
  configurationRevision: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shippingSettingsSchema.index({ shopId: 1 }, { unique: true, name: 'unique_shipping_settings_per_shop' });

const deliveryEstimateSchema = new Schema({
  minDays: { type: Number, required: true, min: 0, max: 90 },
  maxDays: { type: Number, required: true, min: 0, max: 90 },
}, { _id: false, strict: 'throw' });

const shippingZoneSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  nameNormalized: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
  pincodes: { type: [String], required: true },
  shippingChargePaise: { type: Number, required: true, min: 0 },
  deliveryEstimate: { type: deliveryEstimateSchema },
  status: { type: String, enum: ['active', 'archived'], required: true, default: 'active' },
  archivedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

shippingZoneSchema.index(
  { shopId: 1, nameNormalized: 1 },
  { unique: true, name: 'unique_active_shipping_zone_name', partialFilterExpression: { status: 'active' } },
);
shippingZoneSchema.index(
  { shopId: 1, pincodes: 1 },
  { unique: true, name: 'unique_active_shipping_zone_pincode', partialFilterExpression: { status: 'active' } },
);
shippingZoneSchema.index({ shopId: 1, status: 1, createdAt: 1, _id: 1 }, { name: 'shipping_zones_by_shop' });

export type ShopShippingSettings = InferSchemaType<typeof shippingSettingsSchema>;
export const ShopShippingSettingsModel = (models.ShopShippingSettings as Model<ShopShippingSettings> | undefined)
  ?? model<ShopShippingSettings>('ShopShippingSettings', shippingSettingsSchema);

export type ShippingZone = InferSchemaType<typeof shippingZoneSchema>;
export const ShippingZoneModel = (models.ShippingZone as Model<ShippingZone> | undefined)
  ?? model<ShippingZone>('ShippingZone', shippingZoneSchema);
