import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { supportApi } from "./api";
import type { TicketCategory, TicketFilters, TicketPriority } from "./types";
export function useSupportTickets(f: TicketFilters, cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSupport.directory(f, cursor),
    queryFn: () => supportApi.list(authorizedRequest, f, cursor),
    placeholderData: keepPreviousData,
  });
}
export function useSupportTicket(id: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSupport.detail(id),
    queryFn: () => supportApi.detail(authorizedRequest, id),
    enabled: !!id,
  });
}
export function useSupportActions(id = "") {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () =>
    client.invalidateQueries({ queryKey: queryKeys.shopAdminSupport.all });
  return {
    create: useMutation({
      mutationFn: (input: {
        subject: string;
        category: TicketCategory;
        priority: TicketPriority;
        message: string;
      }) => supportApi.create(authorizedRequest, input),
      onSuccess: done,
    }),
    reply: useMutation({
      mutationFn: (message: string) =>
        supportApi.reply(authorizedRequest, id, message),
      onSuccess: done,
    }),
  };
}
