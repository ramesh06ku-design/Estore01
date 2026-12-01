import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;
const itemSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true }, productId: { type: Schema.Types.ObjectId, required: true }, variantId: { type: Schema.Types.ObjectId },
  stockOnHand: { type: Number, default: 0, min: 0 }, reservedStock: { type: Number, default: 0, min: 0 },
  damagedStock: { type: Number, default: 0, min: 0 }, nonResellableStock: { type: Number, default: 0, min: 0 },
  lowStockThreshold: { type: Number, default: 0, min: 0 },
}, { timestamps: true, strict: 'throw' });
itemSchema.index({ shopId: 1, productId: 1, variantId: 1 }, { unique: true, name: 'unique_inventory_item' });
itemSchema.index({ shopId: 1, stockOnHand: 1 }, { name: 'inventory_stock_lookup' });
export type InventoryItem = InferSchemaType<typeof itemSchema>;
export const InventoryItemModel = (models.InventoryItem as Model<InventoryItem> | undefined) ?? model<InventoryItem>('InventoryItem', itemSchema);
const movementSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true }, inventoryItemId: { type: Schema.Types.ObjectId, required: true, ref: 'InventoryItem' },
  productId: { type: Schema.Types.ObjectId, required: true }, variantId: { type: Schema.Types.ObjectId }, delta: { type: Number, required: true },
  reason: { type: String, enum: ['initial', 'restock', 'correction', 'damage', 'return', 'sale'], required: true }, note: { type: String, maxlength: 500 },
  bucket: { type: String, enum: ['available', 'damaged', 'non_resellable'], default: 'available' }, quantity: { type: Number, min: 0 },
  actorId: { type: Schema.Types.ObjectId, required: true }, balanceAfter: { type: Number, required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });
movementSchema.index({ shopId: 1, inventoryItemId: 1, createdAt: -1 }, { name: 'inventory_movement_history' });
movementSchema.index({ shopId: 1, createdAt: 1, reason: 1 }, { name: 'dashboard_inventory_movements' });
export type InventoryMovement = InferSchemaType<typeof movementSchema>;
export const InventoryMovementModel = (models.InventoryMovement as Model<InventoryMovement> | undefined) ?? model<InventoryMovement>('InventoryMovement', movementSchema);
