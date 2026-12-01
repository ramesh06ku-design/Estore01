export type ProductStatus = "draft" | "published" | "unpublished" | "archived";
export type ProductType = "simple" | "variable";
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}
export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  parentId?: string | null;
  status: "active" | "archived";
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  media?: MediaAsset[];
}
export interface ProductOption {
  name: string;
  values: string[];
}
export interface InventoryItem {
  _id: string;
  variantId?: string;
  stockOnHand: number;
  reservedStock: number;
  availableStock?: number;
  damagedStock: number;
  nonResellableStock: number;
  lowStockThreshold: number;
}
export interface Variant {
  _id: string;
  sku: string;
  optionValues: Record<string, string>;
  pricePaise: number;
  status: "active" | "disabled";
  mediaIds: string[];
}
export interface MediaAsset {
  _id: string;
  status: string;
  deliveryUrl?: string;
  mimeType?: string;
  bytes?: number;
  primary: boolean;
  position: number;
}
export interface Product {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  categoryIds: string[];
  brand?: string;
  productType: ProductType;
  status: ProductStatus;
  basePricePaise: number;
  compareAtPricePaise?: number;
  sku?: string;
  options: ProductOption[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
  variantCount?: number;
  variantSkus?: string[];
  priceRangePaise?: { min: number; max: number } | null;
  inventory?:
    | { onHand: number; reserved: number; available: number }
    | InventoryItem[];
  thumbnailUrl?: string | null;
  variants?: Variant[];
  media?: MediaAsset[];
}
export interface ProductInput {
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  categoryIds: string[];
  brand?: string;
  productType: ProductType;
  basePricePaise: number;
  compareAtPricePaise?: number;
  sku?: string;
  options: ProductOption[];
  tags: string[];
}
export interface Entitlements {
  code: string;
  name: string;
  limits: {
    publishedProducts: number;
    imagesPerProduct: number;
    variantsPerProduct: number;
  };
}
export type MerchantRequest = <T>(
  domain: "shop_member",
  path: string,
  options?: { method?: string; body?: unknown; signal?: AbortSignal },
) => Promise<T>;
