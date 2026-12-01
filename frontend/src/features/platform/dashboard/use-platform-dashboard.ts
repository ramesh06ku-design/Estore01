import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/services/api/query-keys';
import { useAuth } from '@/services/auth/auth-provider';
import { getPlatformOverview, getPlatformTrends } from './api';
import { dashboardDateRange } from './format';
import type { DashboardRangeDays } from './types';

export function usePlatformDashboard(days: DashboardRangeDays) {
  const { authorizedRequest } = useAuth();
  const dates = dashboardDateRange(days);
  const overview = useQuery({
    queryKey: queryKeys.platformDashboard.overview,
    queryFn: () => getPlatformOverview(authorizedRequest),
    staleTime: 60_000,
  });
  const trends = useQuery({
    queryKey: queryKeys.platformDashboard.trends(dates.from, dates.to, 'daily'),
    queryFn: () => getPlatformTrends(authorizedRequest, { ...dates, granularity: 'daily' }),
    staleTime: 60_000,
  });
  return { overview, trends, dates };
}
