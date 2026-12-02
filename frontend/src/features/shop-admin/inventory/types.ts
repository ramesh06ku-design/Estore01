export type StockFilter = "in_stock" | "low_stock" | "out_of_stock";
export interface InventoryRow {
  _id: string;
  productId: string;
  variantId?: string;
  stockOnHand: number;
  reservedStock: number;
  availableStock: number;
  damagedStock: number;
  nonResellableStock: number;
  lowStockThreshold: number;
  updatedAt: string;
  product: { _id: string; name: string; slug: string; sku?: string; status: string; productType: string } | null;
  variant: { _id: string; sku: string; optionValues: Record<string, string>; status: string } | null;
}
export interface InventoryMovement {
  _id: string;
  inventoryItemId: string;
  productId: string;
  variantId?: string;
  delta: number;
  quantity?: number;
  reason: string;
  bucket: string;
  balanceAfter: number;
  createdAt: string;
}
export interface CursorPage<T> { items: T[]; nextCursor: string | null }
export interface InventoryFilters { limit: number; search?: string; stock?: StockFilter }
export interface AdjustmentInput { delta: number; reason: "restock" | "correction" | "damage" | "return"; note?: string }
