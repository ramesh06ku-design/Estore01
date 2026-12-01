import type { RequestOptions } from "@/services/api/types";
import type {
  AlertsData,
  DashboardRange,
  InventoryData,
  OrdersData,
  OverviewData,
  SalesData,
} from "./types";
type MerchantRequest = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
const query = (values: Record<string, string | number>) =>
  new URLSearchParams(
    Object.entries(values).map(([key, value]) => [key, String(value)]),
  ).toString();
export const getOverview = (request: MerchantRequest) =>
  request<OverviewData>("shop_member", "/tenant/admin/dashboard/overview");
export const getSales = (request: MerchantRequest, range: DashboardRange) =>
  request<SalesData>(
    "shop_member",
    `/tenant/admin/dashboard/sales?${query({ from: range.from, to: range.to, granularity: range.granularity })}`,
  );
export const getInventory = (request: MerchantRequest, range: DashboardRange) =>
  request<InventoryData>(
    "shop_member",
    `/tenant/admin/dashboard/inventory?${query({ from: range.from, to: range.to, limit: 8 })}`,
  );
export const getOrders = (request: MerchantRequest) =>
  request<OrdersData>("shop_member", "/tenant/admin/dashboard/orders?limit=8");
export const getAlerts = (request: MerchantRequest) =>
  request<AlertsData>("shop_member", "/tenant/admin/dashboard/alerts?limit=20");
