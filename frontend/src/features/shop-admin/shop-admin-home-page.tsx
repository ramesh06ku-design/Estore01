import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/cx";
import { useAuth } from "@/services/auth/auth-provider";
import { MerchantDashboardSkeleton } from "./dashboard/dashboard-skeleton";
import {
  customRange,
  rangeForPreset,
  type DatePreset,
} from "./dashboard/date-range";
import { useDashboardRefresh, useMerchantDashboard } from "./dashboard/hooks";
import {
  MerchantDashboardError,
  MerchantDashboardView,
} from "./dashboard/merchant-dashboard-view";

const presets: Array<{ value: Exclude<DatePreset, "custom">; label: string }> =
  [
    { value: "today", label: "Today" },
    { value: "7d", label: "7 days" },
    { value: "30d", label: "30 days" },
    { value: "month", label: "This month" },
  ];

export function ShopAdminHomePage() {
  const { sessions } = useAuth();
  const initial = useMemo(() => rangeForPreset("30d"), []);
  const [preset, setPreset] = useState<DatePreset>("30d");
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const range =
    preset === "custom"
      ? customRange(customFrom, customTo)
      : rangeForPreset(preset);
  const dashboard = useMerchantDashboard(range);
  const refresh = useDashboardRefresh();
  const queries = Object.values(dashboard);
  const loading = queries.some((query) => query.isLoading);
  const errorQuery = queries.find((query) => query.isError);
  const refreshing = queries.some((query) => query.isFetching);
  const lastUpdated = Math.min(
    ...queries.map((query) => query.dataUpdatedAt).filter(Boolean),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shop dashboard"
        description="Verified commerce performance, inventory health and operational priorities for this shop."
        breadcrumbs={[{ label: "Shop Admin" }, { label: "Dashboard" }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge>
              {sessions.shop_member?.principal.role.replace("_", " ")}
            </Badge>
            <a
              href="/"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              View store
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </div>
        }
      />

      <section
        aria-label="Dashboard date filters"
        className="flex flex-col gap-3 rounded-card border border-slate-200 bg-white p-3 shadow-card lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {presets.map((item) => (
            <button
              key={item.value}
              type="button"
              className={cx(
                "min-h-9 rounded-md px-3 text-xs font-semibold transition",
                preset === item.value
                  ? "bg-white text-brand-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-950",
              )}
              onClick={() => setPreset(item.value)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className={cx(
              "min-h-9 rounded-md px-3 text-xs font-semibold transition",
              preset === "custom"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-950",
            )}
            onClick={() => setPreset("custom")}
          >
            Custom
          </button>
        </div>
        {preset === "custom" && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="text-xs font-semibold text-slate-600">
              From
              <input
                aria-label="From date"
                type="date"
                required
                max={customTo}
                value={customFrom}
                onChange={(event) =>
                  event.target.value && setCustomFrom(event.target.value)
                }
                className="mt-1 block min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              To
              <input
                aria-label="To date"
                type="date"
                required
                min={customFrom}
                value={customTo}
                onChange={(event) =>
                  event.target.value && setCustomTo(event.target.value)
                }
                className="mt-1 block min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
              />
            </label>
          </div>
        )}
        <Button
          variant="secondary"
          className="lg:hidden"
          onClick={() => void refresh()}
          loading={refreshing}
        >
          Refresh
        </Button>
      </section>

      {loading ? (
        <MerchantDashboardSkeleton />
      ) : errorQuery ? (
        <MerchantDashboardError
          error={errorQuery.error}
          onRetry={() => void refresh()}
        />
      ) : (
        <MerchantDashboardView
          overview={dashboard.overview.data!}
          sales={dashboard.sales.data!}
          inventory={dashboard.inventory.data!}
          orders={dashboard.orders.data!}
          alerts={dashboard.alerts.data!}
          lastUpdated={lastUpdated}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
        />
      )}
    </div>
  );
}
