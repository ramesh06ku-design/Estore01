import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { shipmentsApi } from "./api";
import type {
  CreateShipmentInput,
  ShipmentFilters,
  ShipmentStatus,
} from "./types";
export function useShipments(f: ShipmentFilters, cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminShipments.directory(f, cursor),
    queryFn: () => shipmentsApi.list(authorizedRequest, f, cursor),
    placeholderData: keepPreviousData,
  });
}
export function useShipment(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminShipments.detail(id),
    queryFn: () => shipmentsApi.detail(authorizedRequest, id),
    enabled: !!id,
  });
}
export function useShipmentActions(id = "") {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.shopAdminShipments.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminOrders.all }),
      client.invalidateQueries({ queryKey: queryKeys.shopAdminDashboard.all }),
    ]);
  };
  return {
    create: useMutation({
      mutationFn: (input: CreateShipmentInput) =>
        shipmentsApi.create(authorizedRequest, input),
      onSuccess: done,
    }),
    transition: useMutation({
      mutationFn: ({
        status,
        message,
      }: {
        status: ShipmentStatus;
        message: string;
      }) => shipmentsApi.transition(authorizedRequest, id, status, message),
      onSuccess: done,
    }),
    note: useMutation({
      mutationFn: (note: string) =>
        shipmentsApi.note(authorizedRequest, id, note),
      onSuccess: done,
    }),
  };
}
