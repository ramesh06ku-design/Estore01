import type {
  Category,
  CursorPage,
  Entitlements,
  MerchantRequest,
  Product,
  ProductInput,
  Variant,
} from "./types";
const query = (values: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    if (
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean"
    )
      p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
export const catalogApi = {
  deleteCategory: (r: MerchantRequest, id: string) =>
  r<{ message: string }>(
    "shop_member",
    `/tenant/admin/catalog/categories/${encodeURIComponent(id)}/permanent`,
    { method: "DELETE" },
  ),
  products: (r: MerchantRequest, f: Record<string, unknown>) =>
    r<CursorPage<Product>>(
      "shop_member",
      `/tenant/admin/catalog/products${query(f)}`,
    ),
  product: (r: MerchantRequest, id: string) =>
    r<Product>("shop_member", `/tenant/admin/catalog/products/${id}`),
  createProduct: (r: MerchantRequest, input: ProductInput) =>
    r<Product>("shop_member", "/tenant/admin/catalog/products", {
      method: "POST",
      body: input,
    }),
  updateProduct: (
    r: MerchantRequest,
    id: string,
    input: Partial<ProductInput>,
  ) =>
    r<Product>("shop_member", `/tenant/admin/catalog/products/${id}`, {
      method: "PATCH",
      body: input,
    }),
  transition: (
    r: MerchantRequest,
    id: string,
    action: "publish" | "unpublish" | "archive",
  ) =>
    r<Product>(
      "shop_member",
      `/tenant/admin/catalog/products/${id}/${action}`,
      { method: "POST" },
    ),
  categories: (r: MerchantRequest, f: Record<string, unknown>) =>
    r<CursorPage<Category>>(
      "shop_member",
      `/tenant/admin/catalog/categories${query(f)}`,
    ),
  createCategory: (
    r: MerchantRequest,
    input: Omit<Category, "_id" | "status" | "createdAt" | "updatedAt">,
  ) =>
    r<Category>("shop_member", "/tenant/admin/catalog/categories", {
      method: "POST",
      body: input,
    }),
  updateCategory: (r: MerchantRequest, id: string, input: Partial<Category>) =>
    r<Category>("shop_member", `/tenant/admin/catalog/categories/${id}`, {
      method: "PATCH",
      body: input,
    }),
  archiveCategory: (r: MerchantRequest, id: string) =>
    r<void>("shop_member", `/tenant/admin/catalog/categories/${id}`, {
      method: "DELETE",
    }),
  addVariant: (
    r: MerchantRequest,
    id: string,
    input: {
      sku: string;
      optionValues: Record<string, string>;
      pricePaise: number;
      initialStock: number;
      lowStockThreshold: number;
    },
  ) =>
    r<Variant>("shop_member", `/tenant/admin/catalog/products/${id}/variants`, {
      method: "POST",
      body: input,
    }),
  updateVariant: (
    r: MerchantRequest,
    pid: string,
    id: string,
    input: Partial<Variant>,
  ) =>
    r<Variant>(
      "shop_member",
      `/tenant/admin/catalog/products/${pid}/variants/${id}`,
      { method: "PATCH", body: input },
    ),
  archiveVariant: (r: MerchantRequest, pid: string, id: string) =>
    r<void>(
      "shop_member",
      `/tenant/admin/catalog/products/${pid}/variants/${id}`,
      { method: "DELETE" },
    ),
  entitlements: (r: MerchantRequest) =>
    r<Entitlements>("shop_member", "/tenant/admin/catalog/entitlements"),
  authorizeMedia: (r: MerchantRequest, body: unknown) =>
    r<{ mediaId: string; uploadToken: string; provider: unknown }>(
      "shop_member",
      "/tenant/admin/catalog/media/authorize",
      { method: "POST", body },
    ),
  completeMedia: (r: MerchantRequest, id: string, body: unknown) =>
    r<unknown>("shop_member", `/tenant/admin/catalog/media/${id}/complete`, {
      method: "POST",
      body,
    }),
  removeMedia: (r: MerchantRequest, id: string) =>
    r<void>("shop_member", `/tenant/admin/catalog/media/${id}`, {
      method: "DELETE",
    }),
  updateMedia: (r: MerchantRequest, id: string, body: { position?: number; primary?: boolean }) =>
    r<unknown>("shop_member", `/tenant/admin/catalog/media/${id}`, { method: "PATCH", body }),
};
