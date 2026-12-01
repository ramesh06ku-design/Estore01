import type { RequestOptions } from '@/services/api/types';
import type { PlatformOverview, PlatformTrends } from './types';

export type PlatformRequest = <T>(domain: 'platform', path: string, options?: RequestOptions) => Promise<T>;

export function getPlatformOverview(request: PlatformRequest) {
  return request<PlatformOverview>('platform', '/platform/admin/dashboard/overview');
}

export function getPlatformTrends(request: PlatformRequest, range: { from: string; to: string; granularity: 'daily' | 'weekly' | 'monthly' }) {
  const query = new URLSearchParams(range);
  return request<PlatformTrends>('platform', `/platform/admin/dashboard/trends?${query.toString()}`);
}
