import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/services/api/query-keys';
import { useAuth } from '@/services/auth/auth-provider';
import { createShop, getShopAudit, getShopDetail, getShops, setShopMemberPassword, setShopMemberStatus, setShopStatus } from './api';
import type { CreateShopInput, ShopDirectoryFilters } from './types';

export function useShopDirectory(filters: ShopDirectoryFilters, cursor?: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: queryKeys.platformShops.directory(filters, cursor),
    queryFn: () => getShops(authorizedRequest, filters, cursor),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useShopDetail(shopId: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({ queryKey: queryKeys.platformShops.detail(shopId), queryFn: () => getShopDetail(authorizedRequest, shopId), staleTime: 30_000 });
}

export function useShopAudit(shopId: string) {
  const { authorizedRequest } = useAuth();
  return useQuery({ queryKey: queryKeys.platformShops.audit(shopId), queryFn: () => getShopAudit(authorizedRequest, shopId), staleTime: 30_000 });
}

function useInvalidateShopData(shopId?: string) {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.platformShops.all }),
      client.invalidateQueries({ queryKey: queryKeys.platformDashboard.all }),
      ...(shopId ? [client.invalidateQueries({ queryKey: queryKeys.platformShops.detail(shopId) }), client.invalidateQueries({ queryKey: queryKeys.platformShops.audit(shopId) })] : []),
    ]);
  };
}

export function useCreateShop() {
  const { authorizedRequest } = useAuth();
  const invalidate = useInvalidateShopData();
  return useMutation({ mutationFn: (input: CreateShopInput) => createShop(authorizedRequest, input), onSuccess: invalidate });
}

export function useShopStatusMutation(shopId: string) {
  const { authorizedRequest } = useAuth();
  const invalidate = useInvalidateShopData(shopId);
  return useMutation({ mutationFn: (input: { status: 'active' | 'suspended'; reason?: string }) => setShopStatus(authorizedRequest, shopId, input.status, input.reason), onSuccess: invalidate });
}

export function useMemberStatusMutation(shopId: string) {
  const { authorizedRequest } = useAuth();
  const invalidate = useInvalidateShopData(shopId);
  return useMutation({ mutationFn: (input: { memberId: string; status: 'active' | 'disabled'; reason: string }) => setShopMemberStatus(authorizedRequest, shopId, input.memberId, input.status, input.reason), onSuccess: invalidate });
}

export function useMemberPasswordMutation(shopId: string) {
  const { authorizedRequest } = useAuth();
  const invalidate = useInvalidateShopData(shopId);

  return useMutation({
    mutationFn: (input: {
      memberId: string;
      password: string;
    }) =>
      setShopMemberPassword(
        authorizedRequest,
        shopId,
        input.memberId,
        input.password
      ),
    onSuccess: invalidate,
  });
}