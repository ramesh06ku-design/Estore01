import {
  AlertTriangle,
  BadgeIndianRupee,
  Boxes,
  CircleDollarSign,
  Clock3,
  ReceiptIndianRupee,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/feedback/error-state";
import {
  formatCount,
  formatIstDateTime,
  formatPaise,
  titleCase,
} from "@/features/platform/dashboard/format";
import { cx } from "@/lib/cx";
import { MerchantMetricCard } from "./metric-card";
import { SalesChart } from "./sales-chart";
import type {
  AlertsData,
  InventoryData,
  OrdersData,
  OverviewData,
  SalesData,
} from "./types";

const alertLabels: Record<string, string> = {
  direct_upi_review: "Direct UPI payments awaiting verification",
  payment_exception: "Payment exceptions requiring review",
  refund_exception: "Refund exceptions requiring review",
  shipment_exception: "Shipment exceptions requiring review",
  return_review: "Returns awaiting review",
  refund_action: "Refunds awaiting action",
  low_stock: "Low-stock items",
  out_of_stock: "Out-of-stock items",
};

const severityStyle = {
  critical: "bg-rose-50 text-rose-700",
  warning: "bg-amber-50 text-amber-800",
  info: "bg-blue-50 text-blue-700",
};

function customerReference(customerId: string) {
  return customerId.length > 8 ? `…${customerId.slice(-8)}` : customerId;
}

function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="font-semibold tabular-nums text-slate-950">{value}</span>
    </div>
  );
}

function CountRow({ label, count }: { label: string; count: number }) {
  return <ValueRow label={label} value={formatCount(count)} />;
}

export function MerchantDashboardView({
  overview,
  sales,
  inventory,
  orders,
  alerts,
  lastUpdated,
  refreshing,
  onRefresh,
}: {
  overview: OverviewData;
  sales: SalesData;
  inventory: InventoryData;
  orders: OrdersData;
  alerts: AlertsData;
  lastUpdated: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="period-summary-heading">
        <div className="mb-3">
          <h2
            id="period-summary-heading"
            className="text-sm font-bold uppercase tracking-[0.12em] text-slate-500"
          >
            Selected-period performance
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {sales.range.from} to {sales.range.to} · Asia/Kolkata calendar
            boundaries
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <MerchantMetricCard
            label="Gross order value"
            value={formatPaise(sales.summary.grossOrderValuePaise)}
            detail="Non-cancelled order value"
            icon={BadgeIndianRupee}
          />
          <MerchantMetricCard
            label="Orders"
            value={formatCount(sales.summary.totalOrders)}
            detail="Unique orders in this period"
            icon={ShoppingBag}
          />
          <MerchantMetricCard
            label="Verified collections"
            value={formatPaise(sales.summary.verifiedCollectedPaise)}
            detail="Verified payment records only"
            icon={WalletCards}
            tone="green"
          />
          <MerchantMetricCard
            label="Successful refunds"
            value={formatPaise(sales.summary.successfulRefundsPaise)}
            detail="Successful refunds only"
            icon={RotateCcw}
            tone="amber"
          />
          <MerchantMetricCard
            label="Net verified collections"
            value={formatPaise(sales.summary.netCollectedPaise)}
            detail="Collections less refunds; not profit"
            icon={ReceiptIndianRupee}
            tone="green"
          />
          <MerchantMetricCard
            label="Average order value"
            value={formatPaise(sales.summary.averageOrderValuePaise)}
            detail="Gross value per unique order"
            icon={TrendingUp}
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,0.7fr)]">
        <Card className="overflow-hidden shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold text-slate-950">
              Sales and collections trend
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Order value, verified payments and successful refunds remain
              distinct.
            </p>
          </div>
          <div className="p-5">
            <SalesChart sales={sales} />
          </div>
        </Card>
        <Card className="p-5 shadow-sm">
          <h2 className="font-bold text-slate-950">Needs attention</h2>
          <p className="mt-1 text-xs text-slate-500">
            Current operational alerts for this shop
          </p>
          {alerts.alerts.length === 0 ? (
            <div className="mt-6 rounded-lg border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">
              No active operational alerts.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {alerts.alerts.map((alert) => (
                <li key={alert.code} className="flex items-center gap-3 py-3">
                  <span
                    className={cx(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg",
                      severityStyle[alert.severity],
                    )}
                  >
                    <AlertTriangle className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-slate-700">
                    {alertLabels[alert.code] ?? titleCase(alert.code)}
                  </span>
                  <Badge className={severityStyle[alert.severity]}>
                    {formatCount(alert.count)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.65fr)]">
        <Card className="overflow-hidden shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold text-slate-950">Recent orders</h2>
            <p className="mt-1 text-xs text-slate-500">
              The latest tenant-scoped orders; customer references are masked.
            </p>
          </div>
          {orders.recentOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No orders have been placed yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Order</th>
                    <th className="px-4 py-3">Customer ref.</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Fulfillment</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.recentOrders.map((order) => (
                    <tr key={order._id} className="text-sm">
                      <td className="px-5 py-3.5">
                        <span className="font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <p className="text-xs text-slate-500">
                          {formatIstDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                        {customerReference(order.customerId)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge>{titleCase(order.status)}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {titleCase(order.paymentStatus)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {titleCase(order.fulfillmentStatus)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                        {formatPaise(order.totalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card className="p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-950">Order status</h2>
              <p className="mt-1 text-xs text-slate-500">
                Selected-period distribution
              </p>
            </div>
            <CircleDollarSign
              className="size-5 text-slate-400"
              aria-hidden="true"
            />
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {sales.orderStatusDistribution.length ? (
              sales.orderStatusDistribution.map((row) => (
                <CountRow
                  key={row.status}
                  label={titleCase(row.status)}
                  count={row.count}
                />
              ))
            ) : (
              <p className="py-5 text-sm text-slate-500">
                No order status activity.
              </p>
            )}
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Payment methods
            </h3>
            <div className="mt-2 divide-y divide-slate-100">
              {sales.paymentMethodBreakdown.length ? (
                sales.paymentMethodBreakdown.map((row) => (
                  <div
                    key={row.method}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-700">
                        {titleCase(row.method)}
                      </span>
                      <p className="text-xs text-slate-500">
                        {formatCount(row.orderCount)} orders
                      </p>
                    </div>
                    <span className="font-semibold text-slate-950">
                      {formatPaise(row.amountPaise)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="py-4 text-sm text-slate-500">
                  No verified payment methods.
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-950">Inventory health</h2>
              <p className="mt-1 text-xs text-slate-500">
                Read-only stock snapshot
              </p>
            </div>
            <Boxes className="size-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            <CountRow
              label="Available"
              count={inventory.totals.availableStock}
            />
            <CountRow label="Reserved" count={inventory.totals.reservedStock} />
            <CountRow label="Damaged" count={inventory.totals.damagedStock} />
            <CountRow
              label="Non-resellable"
              count={inventory.totals.nonResellableStock}
            />
            <CountRow
              label="Low-stock items"
              count={overview.inventory.lowStock}
            />
            <CountRow
              label="Out-of-stock items"
              count={overview.inventory.outOfStock}
            />
          </div>
        </Card>
        <Card className="p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-950">Store overview</h2>
              <p className="mt-1 text-xs text-slate-500">
                Lifetime shop totals
              </p>
            </div>
            <UsersRound className="size-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            <CountRow label="Customers" count={overview.customers.total} />
            <CountRow
              label="Published products"
              count={overview.products.active}
            />
            <CountRow label="Draft products" count={overview.products.draft} />
            <CountRow
              label="Total orders"
              count={overview.orders.totalOrders}
            />
            <ValueRow
              label="Gross order value"
              value={formatPaise(overview.orders.grossOrderValuePaise)}
            />
          </div>
        </Card>
        <Card className="p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-950">Operational queue</h2>
              <p className="mt-1 text-xs text-slate-500">
                Current workload counts
              </p>
            </div>
            <Clock3 className="size-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            <CountRow
              label="Direct UPI reviews"
              count={overview.operations.pendingDirectUpiVerification}
            />
            <CountRow
              label="Payment exceptions"
              count={overview.operations.openPaymentExceptions}
            />
            <CountRow
              label="Refund exceptions"
              count={overview.operations.openRefundExceptions}
            />
            <CountRow
              label="Pending shipments"
              count={overview.operations.pendingShipments}
            />
            <CountRow
              label="Pending returns"
              count={overview.operations.pendingReturns}
            />
            <CountRow
              label="Publication quota used"
              count={inventory.publicationQuota.used}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Publication limit: {formatCount(inventory.publicationQuota.limit)} ·{" "}
            {formatCount(inventory.publicationQuota.remaining)} remaining
          </p>
        </Card>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          Last updated {lastUpdated ? formatIstDateTime(lastUpdated) : "—"} ·
          Asia/Kolkata
        </p>
        <Button
          variant="secondary"
          className="w-fit"
          onClick={onRefresh}
          loading={refreshing}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Refresh data
        </Button>
      </div>
    </div>
  );
}

export function MerchantDashboardError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <ErrorState
      title="Dashboard unavailable"
      message={
        error instanceof Error
          ? error.message
          : "Unable to load shop dashboard data"
      }
      onRetry={onRetry}
    />
  );
}
