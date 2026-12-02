import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { useAuth } from "@/services/auth/auth-provider";
import { settingsApi } from "./api";
import type {
  PaymentSettings,
  ReturnSettings,
  ShippingSettings,
} from "./types";
export function useShopSettings() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSettings.shop,
    queryFn: () => settingsApi.shop(authorizedRequest),
  });
}
export function usePaymentSettings() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSettings.payment,
    queryFn: () => settingsApi.payment(authorizedRequest),
  });
}
export function useShippingSettings() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSettings.shipping,
    queryFn: () => settingsApi.shipping(authorizedRequest),
  });
}
export function useReturnSettings() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSettings.returns,
    queryFn: () => settingsApi.returns(authorizedRequest),
  });
}
export function useSettingsActions() {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () =>
    client.invalidateQueries({ queryKey: queryKeys.shopAdminSettings.all });
  return {
    shop: useMutation({
      mutationFn: (input: Record<string, unknown>) =>
        settingsApi.updateShop(authorizedRequest, input),
      onSuccess: done,
    }),
    payment: useMutation({
      mutationFn: (input: Partial<PaymentSettings>) =>
        settingsApi.updatePayment(authorizedRequest, input),
      onSuccess: done,
    }),
    shipping: useMutation({
      mutationFn: (input: ShippingSettings) =>
        settingsApi.updateShipping(authorizedRequest, input),
      onSuccess: done,
    }),
    returns: useMutation({
      mutationFn: (input: Partial<ReturnSettings>) =>
        settingsApi.updateReturns(authorizedRequest, input),
      onSuccess: done,
    }),
  };
}
