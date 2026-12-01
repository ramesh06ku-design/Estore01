import { AlertTriangle, ArrowDownToLine, BadgeIndianRupee, Building2, CircleAlert, Clock3, PackageCheck, ReceiptIndianRupee, RefreshCw, RotateCcw, ShieldAlert, Store, Users, WalletCards } from 'lucide-react';
import { ErrorState } from '@/components/feedback/error-state';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cx } from '@/lib/cx';
import { formatCount, formatIstDateTime, formatPaise, pluralize, titleCase } from './format';
import { MetricCard } from './metric-card';
import { TrendChart } from './trend-chart';
import type { DashboardRangeDays, PlatformOverview, PlatformTrends } from './types';

const alertDefinitions = [
  ['pendingShopApprovals', 'Pending shop approvals', Clock3],
  ['pendingDirectUpiVerification', 'Direct UPI verifications', WalletCards],
  ['openPaymentExceptions', 'Payment exceptions', CircleAlert],
  ['openRefundExceptions', 'Refund exceptions', RotateCcw],
  ['shipmentExceptions', 'Shipment exceptions', PackageCheck],
  ['returnsAwaitingReview', 'Returns awaiting review', ArrowDownToLine],
  ['refundsAwaitingAction', 'Refunds awaiting action', ReceiptIndianRupee],
] as const;

export function PlatformDashboardView({ overview, trends, rangeDays, onRangeChange, lastUpdated, refreshing, onRefresh }: { overview: PlatformOverview; trends: PlatformTrends; rangeDays: DashboardRangeDays; onRangeChange: (days: DashboardRangeDays) => void; lastUpdated: number; refreshing: boolean; onRefresh: () => void }) {
  const activeAlerts = alertDefinitions.map(([key, label, icon]) => ({ key, label, icon, count: overview.alerts[key] })).filter((alert) => alert.count > 0);
  const statusRows = Object.entries(overview.shops.byStatus).sort(([, left], [, right]) => right - left);

  return <div className="space-y-6">
    <section aria-labelledby="shop-summary-heading"><div className="mb-3 flex items-center justify-between"><h2 id="shop-summary-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-500">Platform footprint</h2><span className="text-xs text-slate-500">{pluralize(overview.identities.shopAdministrators, 'administrator')} · {pluralize(overview.identities.customers, 'customer')}</span></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Total shops" value={formatCount(overview.shops.total)} detail="All registered tenant shops" icon={Building2} />
      <MetricCard label="Active shops" value={formatCount(overview.shops.active)} detail="Currently operational tenants" icon={Store} tone="emerald" />
      <MetricCard label="Pending approval" value={formatCount(overview.shops.pending)} detail="Awaiting platform review" icon={Clock3} tone="amber" />
      <MetricCard label="Suspended shops" value={formatCount(overview.shops.suspended)} detail="Restricted by platform policy" icon={ShieldAlert} tone="rose" />
    </div></section>

    <section aria-labelledby="commerce-summary-heading"><div className="mb-3"><h2 id="commerce-summary-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-500">Merchant commerce activity</h2><p className="mt-1 text-xs text-slate-500">Customer-to-shop transactions across tenants. These values are not EStore platform revenue.</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Gross order value" value={formatPaise(overview.orders.grossOrderValuePaise)} detail={`${pluralize(overview.orders.totalOrders, 'order')}, excluding cancelled and expired`} icon={BadgeIndianRupee} tone="slate" />
      <MetricCard label="Verified collections" value={formatPaise(overview.customerPayments.verifiedCustomerCollectionPaise)} detail={pluralize(overview.customerPayments.verifiedOrderCount, 'uniquely verified order')} icon={WalletCards} tone="emerald" />
      <MetricCard label="Successful refunds" value={formatPaise(overview.customerPayments.successfulCustomerRefundsPaise)} detail={pluralize(overview.customerPayments.successfulRefundCount, 'successful refund record')} icon={RotateCcw} tone="amber" />
      <MetricCard label="Net customer collections" value={formatPaise(overview.customerPayments.netCustomerCollectionPaise)} detail="Verified collections less successful refunds" icon={ReceiptIndianRupee} />
    </div></section>

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,0.7fr)]">
      <Card className="overflow-hidden shadow-sm"><div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-slate-950">Shop registration trend</h2><p className="mt-1 text-xs text-slate-500">IST calendar days from {trends.range.from} to {trends.range.to}</p></div><div className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-50 p-1" aria-label="Trend date range">{([7, 30, 90] as const).map((days) => <button key={days} type="button" onClick={() => onRangeChange(days)} className={cx('min-h-8 rounded-md px-3 text-xs font-semibold transition', rangeDays === days ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-900')}>{days} days</button>)}</div></div><div className="p-5"><TrendChart points={trends.shopRegistrations} from={trends.range.from} to={trends.range.to} /></div></Card>
      <Card className="p-5 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-bold text-slate-950">Operational alerts</h2><p className="mt-1 text-xs text-slate-500">Items needing platform attention</p></div><span className={cx('flex size-9 items-center justify-center rounded-lg', activeAlerts.length ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')}><AlertTriangle className="size-4" aria-hidden="true" /></span></div>{activeAlerts.length === 0 ? <div className="mt-8 rounded-lg border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">No active operational alerts.</div> : <ul className="mt-4 divide-y divide-slate-100">{activeAlerts.map((alert) => <li key={alert.key} className="flex items-center gap-3 py-3"><span className="flex size-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><alert.icon className="size-4" aria-hidden="true" /></span><span className="flex-1 text-sm font-medium text-slate-700">{alert.label}</span><Badge className="bg-amber-50 text-amber-800">{formatCount(alert.count)}</Badge></li>)}</ul>}</Card>
    </div>

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
      <Card className="overflow-hidden shadow-sm"><div className="border-b border-slate-100 p-5"><h2 className="font-bold text-slate-950">Recent shop registrations</h2><p className="mt-1 text-xs text-slate-500">The ten most recently created tenant shops</p></div>{overview.recentShops.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">No shops have been registered yet.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left"><thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Shop</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Plan</th><th className="px-5 py-3 text-right">Registered</th></tr></thead><tbody className="divide-y divide-slate-100">{overview.recentShops.map((shop) => <tr key={shop._id} className="text-sm"><td className="px-5 py-3.5"><Link to={`/platform/shops/${shop._id}`} className="font-semibold text-slate-900 hover:text-brand-700">{shop.name}</Link><p className="text-xs text-slate-500">{shop.slug}</p></td><td className="px-4 py-3.5"><Badge className={cx(shop.status === 'active' ? 'bg-emerald-50 text-emerald-700' : shop.status === 'suspended' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700')}>{titleCase(shop.status)}</Badge></td><td className="px-4 py-3.5 text-slate-600">{titleCase(shop.planCode)}</td><td className="px-5 py-3.5 text-right text-xs text-slate-500">{formatIstDateTime(shop.createdAt)}</td></tr>)}</tbody></table></div>}</Card>
      <Card className="p-5 shadow-sm"><h2 className="font-bold text-slate-950">Shop status distribution</h2><p className="mt-1 text-xs text-slate-500">Current lifecycle state across all shops</p><div className="mt-5 space-y-4">{statusRows.length === 0 ? <p className="text-sm text-slate-500">No shop status data available.</p> : statusRows.map(([status, count]) => { const percentage = overview.shops.total > 0 ? (count / overview.shops.total) * 100 : 0; return <div key={status}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium text-slate-700">{titleCase(status)}</span><span className="font-semibold text-slate-900">{formatCount(count)}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${percentage}%` }} /></div></div>; })}</div><div className="mt-6 border-t border-slate-100 pt-4"><div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3"><Users className="mt-0.5 size-4 text-slate-500" /><div><p className="text-sm font-semibold text-slate-800">Platform revenue unavailable</p><p className="mt-1 text-xs leading-5 text-slate-500">The backend does not yet expose recognized SaaS fees or commission revenue. Merchant sales are intentionally reported separately.</p></div></div></div></Card>
    </div>

    <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"><p>Last updated {lastUpdated ? formatIstDateTime(lastUpdated) : '—'} · Asia/Kolkata</p><Button variant="secondary" className="w-fit" onClick={onRefresh} loading={refreshing}><RefreshCw className="size-4" aria-hidden="true" />Refresh data</Button></div>
  </div>;
}

export function DashboardError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <ErrorState title="Dashboard unavailable" message={error instanceof Error ? error.message : 'Unable to load platform dashboard data'} onRetry={onRetry} />;
}
