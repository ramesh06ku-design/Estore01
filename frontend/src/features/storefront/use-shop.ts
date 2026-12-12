import { useQuery } from '@tanstack/react-query';
import { currentTenant } from '@/app/config/tenant';
import { apiRequest } from '@/services/api/client';
import { queryKeys } from '@/services/api/query-keys';
import { useAuth } from '@/services/auth/auth-provider';

export interface ShopContextData {
  shop: {
    shopId: string;
    slug: string;
    name: string;
    status: 'active' | 'suspended';
    description?: string;
    contactEmail?: string;
    contactPhone?: string;
    supportEmail?: string;
    supportPhone?: string;
    policies?: { privacy?: string; terms?: string; shipping?: string; returns?: string };
  };
  media?: {
  logo?: {
    _id: string;
    deliveryUrl?: string;
    mimeType?: string;
  } | null;

  banner?: {
    _id: string;
    deliveryUrl?: string;
    mimeType?: string;
  } | null;
};
}

export function usePublicShop() {
  const tenant = currentTenant();
  return useQuery({
    queryKey: queryKeys.shop(tenant.slug ?? 'unknown'),
    queryFn: ({ signal }) => apiRequest<ShopContextData>('/tenant/shop', { signal }),
    enabled: Boolean(tenant.slug),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useAdminShop() {
  const tenant = currentTenant();
  const { authorizedRequest } = useAuth();
  return useQuery({
    queryKey: [...queryKeys.shop(tenant.slug ?? 'unknown'), 'admin'],
    queryFn: ({ signal }) => authorizedRequest<ShopContextData>('shop_member', '/tenant/shop/admin', { signal }),
    enabled: Boolean(tenant.slug),
    staleTime: 5 * 60_000,
    retry: false,
  });
}
