import { Alert } from "@/components/feedback/alert";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PackageCheck } from "lucide-react";
import { formatPaise } from "../catalog/money";
import { useSubscriptionOverview } from "./hooks";
export function SubscriptionOverviewPage() {
  const query = useSubscriptionOverview();
  if (query.isLoading) return <Skeleton className="h-96" />;
  if (query.isError || !query.data)
    return (
      <ErrorState
        title="Subscription unavailable"
        message={query.error?.message ?? "Subscription data was not returned"}
        onRetry={() => void query.refetch()}
      />
    );
  const { subscription, entitlements, quota } = query.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscription"
        description="Current assigned plan, immutable subscription snapshot and enforced usage allowances."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Subscription" },
        ]}
      />
      <Alert>
        Plan changes, renewals and billing actions are controlled by the
        platform administrator. This page is read-only.
      </Alert>
      {!subscription ? (
        <EmptyState
          icon={PackageCheck}
          title="No active subscription"
          description="The platform has not assigned an active or scheduled subscription."
        />
      ) : (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase text-slate-500">
                  Assigned plan
                </p>
                <h2 className="mt-1 text-2xl font-bold">
                  {subscription.planSnapshot.name}
                </h2>
                <p className="text-sm text-slate-500">
                  {subscription.planSnapshot.code} · version{" "}
                  {subscription.planSnapshot.version}
                </p>
              </div>
              <Badge>{subscription.state.replaceAll("_", " ")}</Badge>
            </div>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Price snapshot</dt>
                <dd className="font-semibold">
                  {formatPaise(subscription.planSnapshot.pricePaise)} /{" "}
                  {subscription.planSnapshot.billingInterval}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Starts</dt>
                <dd>
                  {new Date(subscription.startsAt).toLocaleDateString("en-IN")}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Renewal / expiry</dt>
                <dd>
                  {subscription.renewsAt
                    ? new Date(subscription.renewsAt).toLocaleDateString(
                        "en-IN",
                      )
                    : subscription.endsAt
                      ? new Date(subscription.endsAt).toLocaleDateString(
                          "en-IN",
                        )
                      : "Not scheduled"}
                </dd>
              </div>
            </dl>
          </Card>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs uppercase text-slate-500">
                Published products
              </p>
              <p className="mt-2 text-2xl font-bold">
                {quota.publicationQuota.used} / {quota.publicationQuota.limit}
              </p>
              <p className="text-xs text-slate-500">
                {quota.publicationQuota.overLimit
                  ? "Over current allowance"
                  : `${quota.publicationQuota.remaining} remaining`}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-slate-500">
                Images per product
              </p>
              <p className="mt-2 text-2xl font-bold">
                {entitlements.limits.imagesPerProduct}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-slate-500">
                Variants per product
              </p>
              <p className="mt-2 text-2xl font-bold">
                {entitlements.limits.variantsPerProduct}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-slate-500">Catalog plan</p>
              <p className="mt-2 text-xl font-bold">{entitlements.name}</p>
            </Card>
          </section>
          <Card className="p-5">
            <h2 className="font-bold">Features</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(entitlements.features).map(([name, enabled]) => (
                <Badge
                  key={name}
                  className={enabled ? "" : "bg-slate-100 text-slate-500"}
                >
                  {name.replaceAll(/([A-Z])/g, " $1")} ·{" "}
                  {enabled ? "available" : "unavailable"}
                </Badge>
              ))}
              {!Object.keys(entitlements.features).length && (
                <p className="text-sm text-slate-500">
                  No additional feature flags are assigned.
                </p>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
