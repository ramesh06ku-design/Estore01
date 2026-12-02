import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ActionDialog } from "@/features/platform/shops/action-dialog";
import { formatPaise } from "../catalog/money";
import {
  usePaymentActions,
  usePaymentExceptions,
  usePaymentTransactions,
} from "./hooks";
export function PaymentDirectoryPage() {
  const tx = usePaymentTransactions();
  const exceptions = usePaymentExceptions();
  const actions = usePaymentActions();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(0);
  const [resolving, setResolving] = useState<string>();
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tx.data ?? []).filter(
      (x) =>
        (!type || x.type === type) &&
        (!q ||
          [x.provider, x.providerTransactionId, x.orderId, x.attemptId].some(
            (v) => v.toLowerCase().includes(q),
          )),
    );
  }, [search, tx.data, type]);
  const pageSize = 20;
  const visibleRows = rows.slice(page * pageSize, (page + 1) * pageSize);
  const collected = (tx.data ?? [])
    .filter((x) => x.type === "payment_success" || x.type === "manual_approval")
    .reduce((s, x) => s + x.amountPaise, 0);
  const failed = (tx.data ?? []).filter(
    (x) => x.type === "payment_failure",
  ).length;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments"
        description="Verified financial transactions and reconciliation exceptions. Submitted evidence is never counted as collection."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Payments" },
        ]}
        action={
          <Link to="/admin/payments/review">
            <Button>Direct UPI review</Button>
          </Link>
        }
      />
      <section className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Verified collections
          </p>
          <p className="mt-2 text-2xl font-bold">{formatPaise(collected)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Failed transactions
          </p>
          <p className="mt-2 text-2xl font-bold">{failed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">Open exceptions</p>
          <p className="mt-2 text-2xl font-bold">
            {
              (exceptions.data ?? []).filter((x) => x.status !== "resolved")
                .length
            }
          </p>
        </Card>
      </section>
      <Card className="grid gap-3 p-4 md:grid-cols-[1fr_14rem_auto]">
        <Input
          aria-label="Search transactions"
          placeholder="Provider, reference or order"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Transaction type"
          className="min-h-11 rounded-lg border px-3"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All transaction types</option>
          {[
            "payment_success",
            "payment_failure",
            "manual_approval",
            "manual_rejection",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <Button
          variant="ghost"
          aria-label="Refresh payments"
          onClick={() => void Promise.all([tx.refetch(), exceptions.refetch()])}
        >
          <RefreshCw className="size-4" />
        </Button>
      </Card>
      {tx.isLoading ? (
        <Skeleton className="h-72" />
      ) : tx.isError ? (
        <ErrorState
          title="Payments unavailable"
          message={tx.error.message}
          onRetry={() => void tx.refetch()}
        />
      ) : !rows.length ? (
        <EmptyState
          icon={CreditCard}
          title="No payment transactions"
          description="No verified or failed transactions match the filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {[
                    "Reference",
                    "Provider",
                    "Type",
                    "Order",
                    "Amount",
                    "Occurred",
                  ].map((x) => (
                    <th className="px-4 py-3" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleRows.map((x) => (
                  <tr key={x._id}>
                    <td className="px-4 py-3 font-mono text-xs">
                      {x.providerTransactionId}
                    </td>
                    <td className="px-4">{x.provider}</td>
                    <td className="px-4">
                      <Badge>{x.type.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-4 font-mono text-xs">{x.orderId}</td>
                    <td className="px-4 font-semibold">
                      {formatPaise(x.amountPaise)}
                    </td>
                    <td className="px-4 text-xs text-slate-500">
                      {new Date(x.occurredAt).toLocaleString("en-IN")}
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
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">Page {page + 1}</span>
            <Button
              variant="secondary"
              disabled={(page + 1) * pageSize >= rows.length}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </Card>
      )}
      <Card className="p-5">
        <h2 className="font-bold">Reconciliation exceptions</h2>
        <div className="mt-3 space-y-3">
          {(exceptions.data ?? []).map((x) => (
            <div
              key={x._id}
              className="flex flex-col justify-between gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-semibold">{x.type.replaceAll("_", " ")}</p>
                <p className="text-xs text-slate-500">
                  {x.status} · {new Date(x.createdAt).toLocaleString("en-IN")}
                </p>
              </div>
              {x.status !== "resolved" && (
                <Button variant="secondary" onClick={() => setResolving(x._id)}>
                  Resolve with note
                </Button>
              )}
            </div>
          ))}
          {exceptions.data?.length === 0 && (
            <p className="text-sm text-slate-500">
              No reconciliation exceptions.
            </p>
          )}
        </div>
      </Card>
      <ActionDialog
        open={!!resolving}
        title="Resolve payment exception"
        description="Resolve only after the discrepancy has been independently reconciled. This creates an audit record."
        confirmLabel="Mark resolved"
        reasonRequired
        loading={actions.resolve.isPending}
        onCancel={() => setResolving(undefined)}
        onConfirm={(note) => {
          if (resolving && note)
            void actions.resolve
              .mutateAsync({ id: resolving, note })
              .then(() => setResolving(undefined));
        }}
      />
    </div>
  );
}
