import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { shopBillingApi } from "./api";
export function useShopBillingOverview() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminBilling.overview,
    queryFn: () => shopBillingApi.overview(authorizedRequest),
  });
}
export function useShopLedger(cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminBilling.ledger(cursor),
    queryFn: () => shopBillingApi.ledger(authorizedRequest, cursor),
    placeholderData: keepPreviousData,
  });
}
export function useShopInvoices(cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminBilling.invoices(cursor),
    queryFn: () => shopBillingApi.invoices(authorizedRequest, cursor),
    placeholderData: keepPreviousData,
  });
}
