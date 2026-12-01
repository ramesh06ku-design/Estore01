import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { useAuth } from "@/services/auth/auth-provider";
import {
  getAlerts,
  getInventory,
  getOrders,
  getOverview,
  getSales,
} from "./api";
import type { DashboardRange } from "./types";
export function useMerchantDashboard(range: DashboardRange) {
  const { authorizedRequest } = useAuth();
  return {
    overview: useQuery({
      queryKey: queryKeys.shopAdminDashboard.overview,
      queryFn: () => getOverview(authorizedRequest),
    }),
    sales: useQuery({
      queryKey: queryKeys.shopAdminDashboard.sales(
        range.from,
        range.to,
        range.granularity,
      ),
      queryFn: () => getSales(authorizedRequest, range),
    }),
    inventory: useQuery({
      queryKey: queryKeys.shopAdminDashboard.inventory(range.from, range.to),
      queryFn: () => getInventory(authorizedRequest, range),
    }),
    orders: useQuery({
      queryKey: queryKeys.shopAdminDashboard.orders,
      queryFn: () => getOrders(authorizedRequest),
    }),
    alerts: useQuery({
      queryKey: queryKeys.shopAdminDashboard.alerts,
      queryFn: () => getAlerts(authorizedRequest),
    }),
  };
}
export function useDashboardRefresh() {
  const client = useQueryClient();
  return () =>
    client.invalidateQueries({ queryKey: queryKeys.shopAdminDashboard.all });
}
