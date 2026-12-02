import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { useAuth } from "@/services/auth/auth-provider";
import { paymentsApi } from "./api";
export function usePaymentTransactions() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminPayments.transactions(100),
    queryFn: () => paymentsApi.transactions(authorizedRequest),
  });
}
export function usePaymentReview() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminPayments.review(100),
    queryFn: () => paymentsApi.queue(authorizedRequest),
  });
}
export function usePaymentEvidence(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminPayments.evidence(id),
    queryFn: () => paymentsApi.evidence(authorizedRequest, id),
    enabled: !!id,
  });
}
export function usePaymentExceptions() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminPayments.exceptions(100),
    queryFn: () => paymentsApi.exceptions(authorizedRequest),
  });
}
export function usePaymentActions() {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.shopAdminPayments.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminOrders.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminDashboard.all }),
    ]);
  };
  return {
    approve: useMutation({
      mutationFn: ({
        id,
        input,
      }: {
        id: string;
        input: {
          bankReceiptChecked: true;
          verifiedAmountPaise: number;
          verifiedRecipient: string;
          notes: string;
        };
      }) => paymentsApi.approve(authorizedRequest, id, input),
      onSuccess: done,
    }),
    reject: useMutation({
      mutationFn: ({ id, notes }: { id: string; notes: string }) =>
        paymentsApi.reject(authorizedRequest, id, notes),
      onSuccess: done,
    }),
    resolve: useMutation({
      mutationFn: ({ id, note }: { id: string; note: string }) =>
        paymentsApi.resolve(authorizedRequest, id, note),
      onSuccess: done,
    }),
  };
}
