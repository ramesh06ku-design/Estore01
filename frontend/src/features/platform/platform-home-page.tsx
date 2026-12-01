import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/navigation/page-header';
import { Badge } from '@/components/ui/badge';
import { DashboardError, PlatformDashboardView } from './dashboard/platform-dashboard-view';
import { DashboardSkeleton } from './dashboard/dashboard-skeleton';
import { usePlatformDashboard } from './dashboard/use-platform-dashboard';
import type { DashboardRangeDays } from './dashboard/types';

export function PlatformHomePage() {
  const [rangeDays, setRangeDays] = useState<DashboardRangeDays>(30);
  const { overview, trends } = usePlatformDashboard(rangeDays);
  const error = overview.error ?? trends.error;

  async function refresh() { await Promise.all([overview.refetch(), trends.refetch()]); }

  return <div className="space-y-7"><PageHeader title="Platform overview" description="Monitor tenant growth, merchant commerce activity and operational exceptions across EStore Website." breadcrumbs={[{ label: 'Platform' }, { label: 'Overview' }]} action={<Badge className="w-fit bg-brand-50 text-brand-800"><ShieldCheck className="mr-1 size-3.5" />Super Admin</Badge>} />
    {overview.isPending || trends.isPending ? <DashboardSkeleton /> : error || !overview.data || !trends.data ? <DashboardError error={error} onRetry={() => void refresh()} /> : <PlatformDashboardView overview={overview.data} trends={trends.data} rangeDays={rangeDays} onRangeChange={setRangeDays} lastUpdated={Math.max(overview.dataUpdatedAt, trends.dataUpdatedAt)} refreshing={overview.isFetching || trends.isFetching} onRefresh={() => void refresh()} />}
  </div>;
}
