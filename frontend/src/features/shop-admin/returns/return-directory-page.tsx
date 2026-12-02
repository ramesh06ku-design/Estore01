import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatPaise } from "../catalog/money";
import { useRefundHistory, useReturns } from "./hooks";
import type { ReturnFilters, ReturnStatus } from "./types";
const statuses: ReturnStatus[] = [
  "requested",
  "under_review",
  "approved",
  "rejected",
  "pickup_scheduled",
  "in_transit",
  "received",
  "inspection_pending",
  "inspected",
  "refund_pending",
  "refunded",
  "closed",
];
export function ReturnDirectoryPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState<ReturnFilters>({ limit: 20 });
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const [page, setPage] = useState(0);
  const [refundSearch, setRefundSearch] = useState("");
  const [refundStatus, setRefundStatus] = useState("");
  const [refundPage, setRefundPage] = useState(0);
  const data = useReturns(filters, cursors[page]);
  const refunds = useRefundHistory();
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.data?.items ?? []).filter(
      (x) =>
        !q ||
        [x._id, x.orderId, x.customerId, x.reason].some((v) =>
          v.toLowerCase().includes(q),
        ),
    );
  }, [data.data, search]);
  const refundRows = useMemo(() => {
    const query = refundSearch.trim().toLowerCase();
    return (refunds.data ?? []).filter(
      (refund) =>
        (!refundStatus || refund.status === refundStatus) &&
        (!query ||
          [
            refund._id,
            refund.orderId,
            refund.returnRequestId,
            refund.provider,
            refund.providerRefundId ?? "",
            refund.manualReference ?? "",
          ].some((value) => value.toLowerCase().includes(query))),
    );
  }, [refundSearch, refundStatus, refunds.data]);
  const visibleRefunds = refundRows.slice(
    refundPage * 20,
    (refundPage + 1) * 20,
  );
  function apply(e: React.FormEvent) {
    e.preventDefault();
    setFilters({
      limit: 20,
      ...(status ? { status: status as ReturnStatus } : {}),
    });
    setPage(0);
    setCursors([undefined]);
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Returns & refunds"
        description="Return review, inventory disposition and bounded verified refunds."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Returns & refunds" },
        ]}
      />
      <Card className="p-4">
        <form
          className="grid gap-3 md:grid-cols-[1fr_15rem_auto]"
          onSubmit={apply}
        >
          <Input
            aria-label="Search current return page"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search return, order or customer"
          />
          <select
            aria-label="Return status"
            className="min-h-11 rounded-lg border px-3"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Button type="submit">Apply status</Button>
        </form>
      </Card>
      {data.isLoading ? (
        <Skeleton className="h-72" />
      ) : data.isError ? (
        <ErrorState
          title="Returns unavailable"
          message={data.error.message}
          onRetry={() => void data.refetch()}
        />
      ) : !rows.length ? (
        <EmptyState
          icon={RotateCcw}
          title="No returns found"
          description="No return requests match the current filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[58rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {[
                    "Return",
                    "Order",
                    "Reason",
                    "Return status",
                    "Refund status",
                    "Requested",
                  ].map((x) => (
                    <th className="px-4 py-3" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((x) => (
                  <tr key={x._id}>
                    <td className="px-4 py-3">
                      <Link
                        className="font-semibold text-brand-700"
                        to={`/admin/returns/${x._id}`}
                      >
                        {x._id.slice(-8)}
                      </Link>
                    </td>
                    <td className="px-4">
                      <Link
                        to={`/admin/orders/${x.orderId}`}
                        className="text-brand-700"
                      >
                        {x.orderId.slice(-8)}
                      </Link>
                    </td>
                    <td className="px-4">{x.reason}</td>
                    <td className="px-4">
                      <Badge>{x.status.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-4">
                      <Badge>{x.refundStatus.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-4 text-xs text-slate-500">
                      {new Date(x.createdAt).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t p-4">
            <Button
              variant="secondary"
              disabled={!page}
              onClick={() => setPage((v) => v - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">Page {page + 1}</span>
            <Button
              variant="secondary"
              disabled={!data.data?.nextCursor}
              onClick={() => {
                const c = data.data?.nextCursor;
                if (c) {
                  setCursors((v) => [...v.slice(0, page + 1), c]);
                  setPage((v) => v + 1);
                }
              }}
            >
              Next
            </Button>
          </div>
        </Card>
      )}
      <Card className="p-5">
        <h2 className="font-bold">Refund history</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input
            aria-label="Search refunds"
            placeholder="Search return, order or provider reference"
            value={refundSearch}
            onChange={(event) => {
              setRefundSearch(event.target.value);
              setRefundPage(0);
            }}
          />
          <select
            aria-label="Refund status"
            className="min-h-11 rounded-lg border px-3"
            value={refundStatus}
            onChange={(event) => {
              setRefundStatus(event.target.value);
              setRefundPage(0);
            }}
          >
            <option value="">All refund statuses</option>
            {[
              "pending",
              "processing",
              "succeeded",
              "failed",
              "manual_review",
            ].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <div className="mt-3 space-y-3">
          {visibleRefunds.map((x) => (
            <div
              key={x._id}
              className="flex flex-col justify-between gap-2 rounded-lg border p-3 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-semibold">
                  {x.provider.replaceAll("_", " ")} ·{" "}
                  {formatPaise(x.amountPaise)}
                </p>
                <p className="text-xs text-slate-500">
                  Return {x.returnRequestId.slice(-8)} ·{" "}
                  {x.providerRefundId ??
                    x.manualReference ??
                    "Pending provider reference"}
                </p>
              </div>
              <Badge>{x.status.replaceAll("_", " ")}</Badge>
            </div>
          ))}
          {refundRows.length === 0 && (
            <p className="text-sm text-slate-500">
              No refunds match the current filters.
            </p>
          )}
        </div>
        {refundRows.length > 0 && (
          <div className="mt-4 flex items-center justify-between border-t pt-4">
            <Button
              variant="secondary"
              disabled={!refundPage}
              onClick={() => setRefundPage((value) => value - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">
              Page {refundPage + 1}
            </span>
            <Button
              variant="secondary"
              disabled={(refundPage + 1) * 20 >= refundRows.length}
              onClick={() => setRefundPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
