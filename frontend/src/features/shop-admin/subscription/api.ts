import type { RequestOptions } from "@/services/api/types";
import type { Entitlements, InventoryQuota, Subscription } from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
export const subscriptionApi = {
  overview: (r: Request) =>
    r<{ subscription: Subscription | null }>(
      "shop_member",
      "/tenant/admin/billing/overview",
    ),
  entitlements: (r: Request) =>
    r<Entitlements>("shop_member", "/tenant/admin/catalog/entitlements"),
  quota: (r: Request) => {
    const now = new Date();
    const from = `${now.getFullYear()}-01-01`;
    const to = `${now.getFullYear()}-12-31`;
    return r<InventoryQuota>(
      "shop_member",
      `/tenant/admin/dashboard/inventory?from=${from}&to=${to}&limit=1`,
    );
  },
};
