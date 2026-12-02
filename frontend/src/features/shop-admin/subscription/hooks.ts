import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/services/auth/auth-provider";
import { queryKeys } from "@/services/api/query-keys";
import { subscriptionApi } from "./api";
export function useSubscriptionOverview() {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.shopAdminSubscription.overview,
    queryFn: async () => {
      const [overview, entitlements, quota] = await Promise.all([
        subscriptionApi.overview(authorizedRequest),
        subscriptionApi.entitlements(authorizedRequest),
        subscriptionApi.quota(authorizedRequest),
      ]);
      return { ...overview, entitlements, quota };
    },
  });
}
