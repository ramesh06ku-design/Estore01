import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

export const returnStatuses = [
  'requested', 'under_review', 'approved', 'rejected', 'pickup_scheduled', 'in_transit',
  'received', 'inspection_pending', 'inspected', 'refund_pending', 'refunded', 'closed',
] as const;
export const refundStatuses = ['not_requested', 'pending', 'processing', 'succeeded', 'failed', 'manual_review'] as const;

const evidenceSchema = new Schema({
  reference: { type: String, required: true, maxlength: 500 },
  kind: { type: String, enum: ['image', 'video', 'document', 'other'], required: true },
  addedBy: { type: Schema.Types.ObjectId, required: true },
  addedAt: { type: Date, required: true, default: Date.now },
}, { _id: true, strict: 'throw' });

const requestSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: 'Customer' },
  status: { type: String, enum: returnStatuses, required: true, default: 'requested' },
  refundStatus: { type: String, enum: refundStatuses, required: true, default: 'not_requested' },
  reason: { type: String, required: true, maxlength: 120 },
  requestHash: { type: String, required: true, maxlength: 64 },
  description: { type: String, maxlength: 2000 },
  evidence: { type: [evidenceSchema], default: [] },
  policyRevision: { type: Number, required: true, min: 0 },
  returnDeadlineAt: { type: Date, required: true },
  decision: {
    outcome: { type: String, enum: ['approved', 'rejected'] },
    reason: { type: String, maxlength: 500 }, notes: { type: String, maxlength: 2000 },
    actorId: { type: Schema.Types.ObjectId }, actorRole: { type: String, maxlength: 40 }, decidedAt: { type: Date },
  },
  reverseShipmentId: { type: Schema.Types.ObjectId, ref: 'Shipment' },
  closedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
requestSchema.index({ shopId: 1, customerId: 1, createdAt: -1, _id: -1 }, { name: 'customer_return_history' });
requestSchema.index({ shopId: 1, status: 1, createdAt: -1, _id: -1 }, { name: 'admin_return_queue' });
requestSchema.index({ shopId: 1, orderId: 1, createdAt: -1 }, { name: 'returns_by_order' });
requestSchema.index({ shopId: 1, customerId: 1, requestHash: 1 }, { unique: true, name: 'unique_customer_return_request' });

const itemSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  returnRequestId: { type: Schema.Types.ObjectId, required: true, ref: 'ReturnRequest' },
  orderId: { type: Schema.Types.ObjectId, required: true, ref: 'Order' },
  orderLineId: { type: Schema.Types.ObjectId, required: true },
  productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant' },
  inventoryItemId: { type: Schema.Types.ObjectId, required: true, ref: 'InventoryItem' },
  name: { type: String, required: true, maxlength: 200 }, sku: { type: String, maxlength: 80 },
  quantity: { type: Number, required: true, min: 1 }, unitPricePaise: { type: Number, required: true, min: 0 },
  condition: { type: String, enum: ['uninspected', 'resellable', 'damaged', 'missing_parts', 'rejected'], required: true, default: 'uninspected' },
  disposition: { type: String, enum: ['pending', 'restock', 'damaged_stock', 'non_resellable', 'return_to_customer'], required: true, default: 'pending' },
  restockedQuantity: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
itemSchema.index({ returnRequestId: 1, orderLineId: 1 }, { unique: true, name: 'unique_return_line_per_request' });
itemSchema.index({ shopId: 1, orderId: 1, orderLineId: 1 }, { name: 'returned_quantity_lookup' });

const inspectionSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  returnRequestId: { type: Schema.Types.ObjectId, required: true, ref: 'ReturnRequest' },
  returnItemId: { type: Schema.Types.ObjectId, required: true, ref: 'ReturnItem' },
  condition: { type: String, enum: ['resellable', 'damaged', 'missing_parts', 'rejected'], required: true },
  disposition: { type: String, enum: ['restock', 'damaged_stock', 'non_resellable', 'return_to_customer'], required: true },
  quantity: { type: Number, required: true, min: 1 }, notes: { type: String, maxlength: 2000 },
  evidence: { type: [evidenceSchema], default: [] }, actorId: { type: Schema.Types.ObjectId, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
inspectionSchema.index({ shopId: 1, returnRequestId: 1, createdAt: 1 }, { name: 'return_inspection_history' });
inspectionSchema.index({ returnItemId: 1 }, { unique: true, name: 'single_authorized_inspection_per_item' });

const settingsSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  enabled: { type: Boolean, required: true, default: false },
  returnWindowDays: { type: Number, required: true, min: 1, max: 365, default: 7 },
  requireApproval: { type: Boolean, required: true, default: true },
  gatewayRefundsEnabled: { type: Boolean, required: true, default: false },
  reversePickupEnabled: { type: Boolean, required: true, default: false },
  policyText: { type: String, maxlength: 10000 }, revision: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
settingsSchema.index({ shopId: 1 }, { unique: true, name: 'unique_return_settings_per_shop' });

export type ReturnRequest = InferSchemaType<typeof requestSchema>;
export const ReturnRequestModel = (models.ReturnRequest as Model<ReturnRequest> | undefined) ?? model<ReturnRequest>('ReturnRequest', requestSchema);
export type ReturnItem = InferSchemaType<typeof itemSchema>;
export const ReturnItemModel = (models.ReturnItem as Model<ReturnItem> | undefined) ?? model<ReturnItem>('ReturnItem', itemSchema);
export type ReturnInspectionEvent = InferSchemaType<typeof inspectionSchema>;
export const ReturnInspectionEventModel = (models.ReturnInspectionEvent as Model<ReturnInspectionEvent> | undefined) ?? model<ReturnInspectionEvent>('ReturnInspectionEvent', inspectionSchema);
export type ShopReturnSettings = InferSchemaType<typeof settingsSchema>;
export const ShopReturnSettingsModel = (models.ShopReturnSettings as Model<ShopReturnSettings> | undefined) ?? model<ShopReturnSettings>('ShopReturnSettings', settingsSchema);
