import { useState } from "react";
import { Link } from "react-router-dom";
import { Truck } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useShipments } from "./hooks";
import type { ShipmentFilters, ShipmentStatus } from "./types";
const statuses: ShipmentStatus[] = [
  "created",
  "packed",
  "dispatched",
  "in_transit",
  "delivery_failed",
  "delivered",
  "rto_initiated",
  "rto_received",
  "ready_for_pickup",
  "picked_up",
  "pickup_failed",
];
export function ShipmentDirectoryPage() {
  const [draft, setDraft] = useState({ orderId: "", status: "" });
  const [filters, setFilters] = useState<ShipmentFilters>({ limit: 20 });
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const [page, setPage] = useState(0);
  const data = useShipments(filters, cursors[page]);
  function apply(e: React.FormEvent) {
    e.preventDefault();
    setFilters({
      limit: 20,
      ...(draft.orderId ? { orderId: draft.orderId } : {}),
      ...(draft.status ? { status: draft.status as ShipmentStatus } : {}),
    });
    setCursors([undefined]);
    setPage(0);
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Shipping"
        description="Tenant-scoped fulfillment, carrier references and tracking state."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Shipping" },
        ]}
      />
      <Card className="p-4">
        <form
          onSubmit={apply}
          className="grid gap-3 md:grid-cols-[1fr_15rem_auto]"
        >
          <Input
            aria-label="Order ID"
            placeholder="Filter by exact order ID"
            value={draft.orderId}
            onChange={(e) =>
              setDraft((v) => ({ ...v, orderId: e.target.value.trim() }))
            }
          />
          <select
            aria-label="Shipment status"
            className="min-h-11 rounded-lg border px-3"
            value={draft.status}
            onChange={(e) =>
              setDraft((v) => ({ ...v, status: e.target.value }))
            }
          >
            <option value="">All statuses</option>
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Button type="submit">Apply</Button>
        </form>
      </Card>
      {data.isLoading ? (
        <Skeleton className="h-72" />
      ) : data.isError ? (
        <ErrorState
          title="Shipments unavailable"
          message={data.error.message}
          onRetry={() => void data.refetch()}
        />
      ) : !data.data?.items.length ? (
        <EmptyState
          icon={Truck}
          title="No shipments found"
          description="Create a shipment from an eligible paid order."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {[
                    "Shipment",
                    "Order",
                    "Method",
                    "Tracking",
                    "Status",
                    "Created",
                  ].map((x) => (
                    <th className="px-4 py-3" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.data.items.map((x) => (
                  <tr key={x._id}>
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/shipments/${x._id}`}
                        className="font-semibold text-brand-700"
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
                    <td className="px-4">
                      {x.fulfillmentType.replaceAll("_", " ")}
                    </td>
                    <td className="px-4">
                      <p>{x.courierName ?? "—"}</p>
                      <p className="text-xs text-slate-500">
                        {x.awbNumber ?? "No AWB"}
                      </p>
                    </td>
                    <td className="px-4">
                      <Badge>{x.status.replaceAll("_", " ")}</Badge>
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
              disabled={!data.data.nextCursor}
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
    </div>
  );
}
