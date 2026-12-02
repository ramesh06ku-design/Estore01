import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { useAuth } from "@/services/auth/auth-provider";
import { teamApi } from "./api";
import type { MemberRole } from "./types";
export function useTeam(status?: "active" | "disabled", cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminTeam.directory({ status }, cursor),
    queryFn: () => teamApi.list(authorizedRequest, status, cursor),
    placeholderData: keepPreviousData,
  });
}
export function useTeamActions() {
  const { authorizedRequest } = useAuth();
  const client = useQueryClient();
  const done = async () =>
    client.invalidateQueries({ queryKey: queryKeys.shopAdminTeam.all });
  return {
    invite: useMutation({
      mutationFn: ({ email, role }: { email: string; role: MemberRole }) =>
        teamApi.invite(authorizedRequest, email, role),
      onSuccess: done,
    }),
    role: useMutation({
      mutationFn: ({ id, role }: { id: string; role: MemberRole }) =>
        teamApi.role(authorizedRequest, id, role),
      onSuccess: done,
    }),
    deactivate: useMutation({
      mutationFn: (id: string) => teamApi.deactivate(authorizedRequest, id),
      onSuccess: done,
    }),
  };
}
