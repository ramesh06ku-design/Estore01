import type { RequestOptions } from "@/services/api/types";
import type {
  PaymentSettings,
  ReturnSettings,
  ShippingSettings,
  ShopSettingsResponse,
} from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
export const settingsApi = {
  shop: (r: Request) =>
    r<ShopSettingsResponse>("shop_member", "/tenant/admin/settings"),
  updateShop: (r: Request, input: Record<string, unknown>) =>
    r<ShopSettingsResponse>("shop_member", "/tenant/admin/settings", {
      method: "PATCH",
      body: input,
    }),
  payment: (r: Request) =>
    r<PaymentSettings>("shop_member", "/tenant/admin/payments/settings"),
  updatePayment: (r: Request, input: Partial<PaymentSettings>) =>
    r<PaymentSettings>("shop_member", "/tenant/admin/payments/settings", {
      method: "PUT",
      body: input,
    }),
  shipping: (r: Request) =>
    r<ShippingSettings>("shop_member", "/tenant/admin/shipping/settings"),
  updateShipping: (r: Request, input: ShippingSettings) =>
    r<ShippingSettings>("shop_member", "/tenant/admin/shipping/settings", {
      method: "PUT",
      body: input,
    }),
  returns: (r: Request) =>
    r<ReturnSettings>("shop_member", "/tenant/admin/returns/settings"),
  updateReturns: (r: Request, input: Partial<ReturnSettings>) =>
    r<ReturnSettings>("shop_member", "/tenant/admin/returns/settings", {
      method: "PUT",
      body: input,
    }),
};
