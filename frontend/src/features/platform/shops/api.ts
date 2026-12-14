import type { RequestOptions } from '@/services/api/types';
import type { AuditEvent, CreateShopInput, CreatedShop, CursorPage, ShopDetail, ShopDirectoryFilters, ShopDirectoryItem, ShopMember } from './types';

type PlatformRequest = <T>(domain: 'platform', path: string, options?: RequestOptions) => Promise<T>;

function queryString(values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); });
  const result = query.toString();
  return result ? `?${result}` : '';
}

export function getShops(request: PlatformRequest, filters: ShopDirectoryFilters, cursor?: string) {
  return request<CursorPage<ShopDirectoryItem>>('platform', `/platform/shops${queryString({ ...filters, cursor })}`);
}

export function getShopDetail(request: PlatformRequest, shopId: string) {
  return request<ShopDetail>('platform', `/platform/shops/${encodeURIComponent(shopId)}`);
}

export function getShopAudit(request: PlatformRequest, shopId: string, cursor?: string) {
  return request<CursorPage<AuditEvent>>('platform', `/platform/shops/${encodeURIComponent(shopId)}/audit${queryString({ limit: 20, cursor })}`);
}

export function createShop(request: PlatformRequest, input: CreateShopInput) {
  return request<CreatedShop>('platform', '/platform/shops', { method: 'POST', body: input });
}

export function setShopStatus(request: PlatformRequest, shopId: string, status: 'active' | 'suspended', reason?: string) {
  return request<ShopDetail['shop']>('platform', `/platform/shops/${encodeURIComponent(shopId)}/status`, { method: 'PATCH', body: { status, ...(reason ? { reason } : {}) } });
}

export function setShopMemberStatus(request: PlatformRequest, shopId: string, memberId: string, status: 'active' | 'disabled', reason: string) {
  return request<ShopMember>('platform', `/platform/shops/${encodeURIComponent(shopId)}/admins/${encodeURIComponent(memberId)}/status`, { method: 'PATCH', body: { status, reason } });
}

export function setShopMemberPassword(
  request: PlatformRequest,
  shopId: string,
  memberId: string,
  password: string
) {
  return request<{ message: string }>(
    'platform',
    `/platform/shops/${encodeURIComponent(shopId)}/admins/${encodeURIComponent(memberId)}/password`,
    {
      method: 'PATCH',
      body: { password },
    }
  );
}