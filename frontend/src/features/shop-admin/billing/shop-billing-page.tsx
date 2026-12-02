import { useState } from "react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatPaise } from "../catalog/money";
import {
  useShopBillingOverview,
  useShopInvoices,
  useShopLedger,
} from "./hooks";
import type { Invoice } from "./types";
export function ShopBillingPage() {
  const [ledgerCursors, setLedgerCursors] = useState<Array<string | undefined>>(
    [undefined],
  );
  const [ledgerPage, setLedgerPage] = useState(0);
  const [invoiceCursors, setInvoiceCursors] = useState<
    Array<string | undefined>
  >([undefined]);
  const [invoicePage, setInvoicePage] = useState(0);
  const [selected, setSelected] = useState<Invoice>();
  const overview = useShopBillingOverview();
  const ledger = useShopLedger(ledgerCursors[ledgerPage]);
  const invoices = useShopInvoices(invoiceCursors[invoicePage]);
  if (overview.isLoading || ledger.isLoading || invoices.isLoading)
    return <Skeleton className="h-[36rem]" />;
  const error = overview.error ?? ledger.error ?? invoices.error;
  if (error || !overview.data || !ledger.data || !invoices.data)
    return (
      <ErrorState
        title="Platform billing unavailable"
        message={error?.message ?? "Billing records were not returned"}
        onRetry={() =>
          void Promise.all([
            overview.refetch(),
            ledger.refetch(),
            invoices.refetch(),
          ])
        }
      />
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform billing"
        description="Read-only platform fees, commissions, ledger and statements for this shop."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Platform billing" },
        ]}
      />
      <Alert>
        Customer order payments are separate. Direct UPI proceeds are never
        netted against platform fees or commissions on this page.
      </Alert>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Outstanding balance
          </p>
          <p className="mt-2 text-2xl font-bold">
            {formatPaise(ledger.data.outstandingBalancePaise)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Daily platform fees
          </p>
          <p className="mt-2 text-2xl font-bold">
            {formatPaise(overview.data.dailyFees.totalPaise)}
          </p>
          <p className="text-xs text-slate-500">
            {overview.data.dailyFees.count} assessments
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Commission assessed
          </p>
          <p className="mt-2 text-2xl font-bold">
            {formatPaise(overview.data.commissions.assessedPaise)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase text-slate-500">
            Commission reversals
          </p>
          <p className="mt-2 text-2xl font-bold">
            {formatPaise(overview.data.commissions.reversedPaise)}
          </p>
        </Card>
      </section>
      <Card className="overflow-hidden">
        <div className="p-5">
          <h2 className="font-bold">Billing ledger</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[58rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {[
                  "Date",
                  "Entry",
                  "Description",
                  "Direction",
                  "Amount",
                  "Reference",
                ].map((x) => (
                  <th key={x} className="px-4 py-3">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.data.items.map((x) => (
                <tr key={x._id}>
                  <td className="px-4 py-3 text-xs">
                    {new Date(x.occurredAt).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4">
                    <Badge>{x.entryType.replaceAll("_", " ")}</Badge>
                  </td>
                  <td className="px-4">{x.description}</td>
                  <td className="px-4">{x.direction}</td>
                  <td className="px-4 font-semibold">
                    {formatPaise(x.amountPaise)}
                  </td>
                  <td className="px-4 font-mono text-xs">{x.referenceKey}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager
          page={ledgerPage}
          next={ledger.data.nextCursor}
          setPage={setLedgerPage}
          setCursors={setLedgerCursors}
        />
      </Card>
      <Card className="overflow-hidden">
        <div className="p-5">
          <h2 className="font-bold">Invoices and statements</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[55rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {[
                  "Number",
                  "Period",
                  "Kind",
                  "Status",
                  "Total",
                  "Outstanding",
                  "Details",
                ].map((x) => (
                  <th key={x} className="px-4 py-3">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.data.items.map((x) => (
                <tr key={x._id}>
                  <td className="px-4 py-3 font-semibold">{x.invoiceNumber}</td>
                  <td className="px-4 text-xs">
                    {new Date(x.periodStart).toLocaleDateString("en-IN")} –{" "}
                    {new Date(x.periodEnd).toLocaleDateString("en-IN")}
                  </td>
                  <td className="px-4">
                    {x.documentKind.replaceAll("_", " ")}
                  </td>
                  <td className="px-4">
                    <Badge>{x.status}</Badge>
                  </td>
                  <td className="px-4">{formatPaise(x.totalPaise)}</td>
                  <td className="px-4">{formatPaise(x.outstandingPaise)}</td>
                  <td className="px-4">
                    <Button variant="secondary" onClick={() => setSelected(x)}>
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager
          page={invoicePage}
          next={invoices.data.nextCursor}
          setPage={setInvoicePage}
          setCursors={setInvoiceCursors}
        />
      </Card>
      {selected && (
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold">{selected.invoiceNumber}</h2>
              <p className="text-sm text-slate-500">
                Immutable statement detail from the tenant billing contract.
              </p>
            </div>
            <Button variant="ghost" onClick={() => setSelected(undefined)}>
              Close
            </Button>
          </div>
          <div className="mt-4 divide-y rounded-lg border">
            {selected.lineItems.map((line, index) => (
              <div
                className="flex justify-between gap-3 p-3 text-sm"
                key={`${line.ledgerEntryId}-${index}`}
              >
                <span>{line.description}</span>
                <strong>{formatPaise(line.amountPaise)}</strong>
              </div>
            ))}
          </div>
          <dl className="ml-auto mt-4 max-w-sm space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatPaise(selected.subtotalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Tax</dt>
              <dd>{formatPaise(selected.taxPaise)}</dd>
            </div>
            <div className="flex justify-between font-bold">
              <dt>Total</dt>
              <dd>{formatPaise(selected.totalPaise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Paid</dt>
              <dd>{formatPaise(selected.paidPaise)}</dd>
            </div>
          </dl>
          {!selected.taxConfigurationFinalized && (
            <Alert>
              Tax configuration was not finalized when this statement was
              produced.
            </Alert>
          )}
        </Card>
      )}
    </div>
  );
}
function Pager({
  page,
  next,
  setPage,
  setCursors,
}: {
  page: number;
  next: string | null;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  setCursors: React.Dispatch<React.SetStateAction<Array<string | undefined>>>;
}) {
  return (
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
        disabled={!next}
        onClick={() => {
          if (next) {
            setCursors((v) => [...v.slice(0, page + 1), next]);
            setPage((v) => v + 1);
          }
        }}
      >
        Next
      </Button>
    </div>
  );
}
