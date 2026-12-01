import { useQuery } from '@tanstack/react-query';
import { Building2, Clock3, Plus, RefreshCw, Search, ShieldAlert, Store } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/navigation/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getPlatformOverview } from '@/features/platform/dashboard/api';
import { formatCount, formatIstDateTime, titleCase } from '@/features/platform/dashboard/format';
import { MetricCard } from '@/features/platform/dashboard/metric-card';
import { queryKeys } from '@/services/api/query-keys';
import { useAuth } from '@/services/auth/auth-provider';
import { useShopDirectory } from './hooks';
import { ShopDirectorySkeleton } from './shop-directory-skeleton';
import { ShopStatusBadge } from './shop-status-badge';
import type { ShopDirectoryFilters, ShopStatus } from './types';

const statuses: Array<{ value: '' | ShopStatus; label: string }> = [
  { value: '', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' }, { value: 'rejected', label: 'Rejected' },
  { value: 'deletion_requested', label: 'Deletion requested' }, { value: 'deleting', label: 'Deleting' }, { value: 'deleted', label: 'Deleted' },
];

const initialFilters: ShopDirectoryFilters = { limit: 20 };

export function ShopDirectoryPage() {
  const { authorizedRequest } = useAuth();
  const [draft, setDraft] = useState({ search: '', status: '', planCode: '', from: '', to: '' });
  const [filters, setFilters] = useState<ShopDirectoryFilters>(initialFilters);
  const [cursors, setCursors] = useState<Array<string | undefined>>([undefined]);
  const [page, setPage] = useState(0);
  const cursor = cursors[page];
  const directory = useShopDirectory(filters, cursor);
  const overview = useQuery({ queryKey: queryKeys.platformDashboard.overview, queryFn: () => getPlatformOverview(authorizedRequest), staleTime: 60_000 });
  const hasFilters = useMemo(() => Object.values(draft).some(Boolean), [draft]);

  function apply(event: FormEvent) {
    event.preventDefault();
    setFilters({ limit: 20, ...(draft.search.trim() ? { search: draft.search.trim() } : {}), ...(draft.status ? { status: draft.status as ShopStatus } : {}), ...(draft.planCode.trim() ? { planCode: draft.planCode.trim().toLowerCase() } : {}), ...(draft.from ? { from: draft.from } : {}), ...(draft.to ? { to: draft.to } : {}) });
    setCursors([undefined]); setPage(0);
  }
  function clear() { setDraft({ search: '', status: '', planCode: '', from: '', to: '' }); setFilters(initialFilters); setCursors([undefined]); setPage(0); }
  function next() { const nextCursor = directory.data?.nextCursor; if (!nextCursor) return; setCursors((current) => [...current.slice(0, page + 1), nextCursor]); setPage((value) => value + 1); }

  return <div className="space-y-6">
    <PageHeader title="Shops" description="Search, review and manage tenant shops without crossing tenant boundaries." breadcrumbs={[{ label: 'Platform', href: '/platform' }, { label: 'Shops' }]} action={<Link to="/platform/shops/new"><Button><Plus className="size-4" />Create shop</Button></Link>} />

    {overview.data && <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Shop status summary">
      <MetricCard label="Total shops" value={formatCount(overview.data.shops.total)} detail="All registered tenants" icon={Building2} />
      <MetricCard label="Active" value={formatCount(overview.data.shops.active)} detail="Operational storefronts" icon={Store} tone="emerald" />
      <MetricCard label="Pending" value={formatCount(overview.data.shops.pending)} detail="Awaiting approval" icon={Clock3} tone="amber" />
      <MetricCard label="Suspended" value={formatCount(overview.data.shops.suspended)} detail="Platform restricted" icon={ShieldAlert} tone="rose" />
    </section>}

    <Card className="p-4 shadow-sm sm:p-5"><form onSubmit={apply} className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-[minmax(13rem,1.5fr)_minmax(10rem,0.8fr)_minmax(9rem,0.7fr)_minmax(9rem,0.7fr)_minmax(9rem,0.7fr)_auto]">
      <label className="relative"><span className="sr-only">Search shops</span><Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-400" /><Input value={draft.search} onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))} placeholder="Search name or slug" className="pl-9" minLength={2} /></label>
      <label><span className="sr-only">Status</span><select value={draft.status} onChange={(event) => setDraft((value) => ({ ...value, status: event.target.value }))} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select></label>
      <label><span className="sr-only">Plan code</span><Input value={draft.planCode} onChange={(event) => setDraft((value) => ({ ...value, planCode: event.target.value }))} placeholder="Plan code" pattern="[a-zA-Z0-9_-]{2,40}" /></label>
      <label><span className="sr-only">Registered from</span><Input type="date" value={draft.from} onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value }))} /></label>
      <label><span className="sr-only">Registered to</span><Input type="date" value={draft.to} onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value }))} /></label>
      <div className="flex gap-2"><Button type="submit">Apply</Button>{hasFilters && <Button type="button" variant="ghost" onClick={clear}>Clear</Button>}</div>
    </form></Card>

    {directory.isLoading ? <ShopDirectorySkeleton /> : directory.isError ? <ErrorState title="Shop directory unavailable" message={directory.error instanceof Error ? directory.error.message : 'Unable to load shops'} onRetry={() => void directory.refetch()} /> : !directory.data?.items.length ? <EmptyState icon={Store} title="No shops found" description={hasFilters ? 'Try clearing or changing the directory filters.' : 'Create the first tenant shop to begin onboarding.'} action={hasFilters ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : undefined} /> : <Card className="overflow-hidden shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5"><p className="text-sm text-slate-500">Page {page + 1} · {directory.data.items.length} results</p><Button variant="ghost" onClick={() => void directory.refetch()} loading={directory.isFetching}><RefreshCw className="size-4" />Refresh</Button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[62rem] text-left"><thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Shop</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Usage</th><th className="px-5 py-3 text-right">Registered</th></tr></thead><tbody className="divide-y divide-slate-100">{directory.data.items.map((shop) => <tr key={shop._id} className="text-sm hover:bg-slate-50"><td className="px-5 py-3.5"><Link to={`/platform/shops/${shop._id}`} className="font-semibold text-slate-950 hover:text-brand-700">{shop.name}</Link><p className="mt-0.5 text-xs text-slate-500">{shop.slug}.localhost</p></td><td className="px-4 py-3.5"><ShopStatusBadge status={shop.status} />{shop.maintenanceMode && <p className="mt-1 text-[11px] text-amber-700">Maintenance</p>}</td><td className="px-4 py-3.5 text-slate-600">{titleCase(shop.planCode)}</td><td className="px-4 py-3.5"><p className="font-medium text-slate-700">{shop.primaryOwner?.displayName ?? 'Not available'}</p><p className="text-xs text-slate-500">{shop.primaryOwner?.email ?? `${shop.owners} owner(s)`}</p></td><td className="px-4 py-3.5 text-xs text-slate-500">{shop.products} products · {shop.customers} customers</td><td className="px-5 py-3.5 text-right text-xs text-slate-500">{formatIstDateTime(shop.createdAt)}</td></tr>)}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-slate-100 p-4"><Button variant="secondary" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</Button><span className="text-xs text-slate-500">Cursor page {page + 1}</span><Button variant="secondary" disabled={!directory.data.nextCursor} onClick={next}>Next</Button></div>
    </Card>}
  </div>;
}
