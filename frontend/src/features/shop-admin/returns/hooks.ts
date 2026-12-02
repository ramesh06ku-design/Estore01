import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { useAuth } from "@/services/auth/auth-provider";
import { returnsApi } from "./api";
import type { InspectionInput, ReturnFilters, ReturnStatus } from "./types";
export function useReturns(f: ReturnFilters, cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminReturns.directory(f, cursor),
    queryFn: () => returnsApi.list(authorizedRequest, f, cursor),
    placeholderData: keepPreviousData,
  });
}
export function useReturn(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminReturns.detail(id),
    queryFn: () => returnsApi.detail(authorizedRequest, id),
    enabled: !!id,
  });
}
export function useReturnRefunds(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminReturns.refunds(id),
    queryFn: () => returnsApi.refunds(authorizedRequest, id),
    enabled: !!id,
  });
}
export function useRefundHistory() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminReturns.refundHistory(100),
    queryFn: () => returnsApi.refundHistory(authorizedRequest),
  });
}
export function useReturnActions(id: string) {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.shopAdminReturns.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminInventory.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminOrders.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminDashboard.all }),
    ]);
  };
  return {
    decide: useMutation({
      mutationFn: ({
        decision,
        reason,
      }: {
        decision: "approved" | "rejected";
        reason: string;
      }) => returnsApi.decide(authorizedRequest, id, decision, reason),
      onSuccess: done,
    }),
    transition: useMutation({
      mutationFn: ({ status, note }: { status: ReturnStatus; note: string }) =>
        returnsApi.transition(authorizedRequest, id, status, note),
      onSuccess: done,
    }),
    inspect: useMutation({
      mutationFn: (input: InspectionInput) =>
        returnsApi.inspect(authorizedRequest, id, input),
      onSuccess: done,
    }),
    gatewayRefund: useMutation({
      mutationFn: ({
        amountPaise,
        idempotencyKey,
      }: {
        amountPaise: number;
        idempotencyKey: string;
      }) =>
        returnsApi.gatewayRefund(
          authorizedRequest,
          id,
          amountPaise,
          idempotencyKey,
        ),
      onSuccess: done,
    }),
    manualRefund: useMutation({
      mutationFn: (input: {
        amountPaise: number;
        idempotencyKey: string;
        reference: string;
        evidenceReference: string;
        bankReceiptChecked: true;
        notes: string;
      }) => returnsApi.manualRefund(authorizedRequest, id, input),
      onSuccess: done,
    }),
  };
}
