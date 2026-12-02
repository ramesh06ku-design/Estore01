import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ActionDialog } from "@/features/platform/shops/action-dialog";
import { useShipment, useShipmentActions } from "./hooks";
import type { ShipmentStatus } from "./types";
const transitions: Partial<Record<ShipmentStatus, ShipmentStatus[]>> = {
  created: ["packed", "ready_for_pickup"],
  packed: ["dispatched"],
  dispatched: ["in_transit", "delivery_failed", "delivered"],
  in_transit: ["delivery_failed", "delivered", "rto_initiated"],
  delivery_failed: ["in_transit", "rto_initiated"],
  rto_initiated: ["rto_received"],
  ready_for_pickup: ["picked_up"],
};
export function ShipmentDetailPage() {
  const { id = "" } = useParams();
  const detail = useShipment(id);
  const actions = useShipmentActions(id);
  const [next, setNext] = useState<ShipmentStatus>();
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState("");
  if (detail.isLoading) return <Skeleton className="h-96" />;
  if (detail.isError || !detail.data)
    return (
      <ErrorState
        title="Shipment unavailable"
        message={detail.error?.message ?? "Shipment not found"}
        onRetry={() => void detail.refetch()}
      />
    );
  const x = detail.data;
  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    try {
      await actions.note.mutateAsync(note.trim());
      setNote("");
      setNotice("Internal shipment note recorded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add note");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={`Shipment ${x._id.slice(-8)}`}
        description={`Created ${new Date(x.createdAt).toLocaleString("en-IN")}`}
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Shipping", href: "/admin/shipments" },
          { label: x._id.slice(-8) },
        ]}
        action={
          <Link to="/admin/shipments">
            <Button variant="secondary">
              <ArrowLeft className="size-4" />
              Back
            </Button>
          </Link>
        }
      />
      {notice && (
        <Alert
          variant={
            notice.includes("recorded") || notice.includes("updated")
              ? "success"
              : "error"
          }
        >
          {notice}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge>{x.status.replaceAll("_", " ")}</Badge>
        <Badge>{x.fulfillmentType.replaceAll("_", " ")}</Badge>
        {(transitions[x.status] ?? [])
          .filter((status) =>
            x.fulfillmentType === "store_pickup"
              ? ["ready_for_pickup", "picked_up"].includes(status)
              : !["ready_for_pickup", "picked_up"].includes(status),
          )
          .map((status) => (
            <Button
              key={status}
              variant="secondary"
              onClick={() => setNext(status)}
            >
              {status.replaceAll("_", " ")}
            </Button>
          ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-bold">Tracking and delivery</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <dt className="text-slate-500">Order</dt>
            <dd>
              <Link
                className="text-brand-700"
                to={`/admin/orders/${x.orderId}`}
              >
                {x.orderId}
              </Link>
            </dd>
            <dt className="text-slate-500">Courier</dt>
            <dd>{x.courierName ?? "Not assigned"}</dd>
            <dt className="text-slate-500">AWB</dt>
            <dd>{x.awbNumber ?? "Not assigned"}</dd>
            <dt className="text-slate-500">Recipient</dt>
            <dd>{x.deliveryAddress.recipientName}</dd>
          </dl>
          <h3 className="mt-5 font-semibold">Items</h3>
          <div className="mt-2 divide-y">
            {x.items.map((item) => (
              <div
                className="flex justify-between py-2 text-sm"
                key={item.orderLineId}
              >
                <span>
                  {item.name}
                  <small className="ml-2 text-slate-500">{item.sku}</small>
                </span>
                <strong>× {item.quantity}</strong>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-bold">Shipment timeline</h2>
          <div className="mt-4 space-y-3">
            {x.timeline.map((event) => (
              <div
                key={event._id}
                className="border-l-2 border-brand-200 pl-3 text-sm"
              >
                <p className="font-semibold">
                  {(event.status ?? event.eventType).replaceAll("_", " ")}
                </p>
                <p className="text-xs text-slate-500">
                  {event.source.replaceAll("_", " ")} ·{" "}
                  {new Date(event.occurredAt).toLocaleString("en-IN")}
                </p>
                {event.publicMessage && <p>{event.publicMessage}</p>}
                {event.location && (
                  <p className="text-xs text-slate-500">{event.location}</p>
                )}
              </div>
            ))}
          </div>
          <form
            className="mt-5 space-y-2 border-t pt-4"
            onSubmit={(e) => void addNote(e)}
          >
            <textarea
              aria-label="Shipment note"
              className="min-h-20 w-full rounded-lg border p-3 text-sm"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />
            <Button type="submit" loading={actions.note.isPending}>
              Add internal note
            </Button>
          </form>
        </Card>
      </div>
      <ActionDialog
        open={!!next}
        title={`Mark ${next?.replaceAll("_", " ")}`}
        description="The backend validates this transition and updates the order fulfillment aggregate transactionally."
        confirmLabel="Confirm shipment status"
        reasonRequired
        loading={actions.transition.isPending}
        onCancel={() => setNext(undefined)}
        onConfirm={(reason) => {
          if (next && reason)
            void actions.transition
              .mutateAsync({ status: next, message: reason })
              .then(() => {
                setNext(undefined);
                setNotice("Shipment status updated.");
              })
              .catch((e) =>
                setNotice(e instanceof Error ? e.message : "Update failed"),
              );
        }}
      />
    </div>
  );
}
