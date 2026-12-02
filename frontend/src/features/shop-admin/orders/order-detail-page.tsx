import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MapPin, UserRound } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ActionDialog } from "@/features/platform/shops/action-dialog";
import { formatPaise } from "../catalog/money";
import { useOrder, useOrderMutations } from "./hooks";
import type { OrderStatus } from "./types";
const actions: Partial<
  Record<
    OrderStatus,
    Array<
      Extract<OrderStatus, "processing" | "shipped" | "delivered" | "cancelled">
    >
  >
> = {
  pending_payment: ["cancelled"],
  payment_review: ["cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
};
export function OrderDetailPage() {
  const { id = "" } = useParams();
  const order = useOrder(id);
  const mutations = useOrderMutations(id);
  const [next, setNext] =
    useState<
      Extract<OrderStatus, "processing" | "shipped" | "delivered" | "cancelled">
    >();
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState("");
  if (order.isLoading) return <Skeleton className="h-96" />;
  if (order.isError || !order.data)
    return (
      <ErrorState
        title="Order unavailable"
        message={order.error?.message ?? "Order not found"}
        onRetry={() => void order.refetch()}
      />
    );
  const data = order.data;
  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 1) return;
    try {
      await mutations.note.mutateAsync(note.trim());
      setNote("");
      setNotice("Order note recorded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add note");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={data.orderNumber}
        description={`Placed ${new Date(data.createdAt).toLocaleString("en-IN")}`}
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Orders", href: "/admin/orders" },
          { label: data.orderNumber },
        ]}
        action={
          <Link to="/admin/orders">
            <Button variant="secondary">
              <ArrowLeft className="size-4" />
              Back
            </Button>
          </Link>
        }
      />
      {notice && (
        <Alert variant={notice.includes("recorded") ? "success" : "error"}>
          {notice}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge>{data.status.replaceAll("_", " ")}</Badge>
        <Badge>{data.paymentStatus.replaceAll("_", " ")}</Badge>
        <Badge>{data.fulfillmentStatus}</Badge>
        {data.paymentStatus === "paid" &&
          ["confirmed", "processing", "shipped"].includes(data.status) && (
            <Link to={`/admin/shipments/new?orderId=${data._id}`}>
              <Button variant="secondary">Create shipment</Button>
            </Link>
          )}
        {(actions[data.status] ?? []).map((status) => (
          <Button
            key={status}
            variant={status === "cancelled" ? "danger" : "secondary"}
            onClick={() => setNext(status)}
          >
            {status.replaceAll("_", " ")}
          </Button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="font-bold">Ordered products</h2>
          <div className="mt-4 divide-y">
            {data.lines.map((line) => (
              <div
                key={line._id}
                className="flex justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold">{line.name}</p>
                  <p className="text-xs text-slate-500">
                    {line.sku ?? "No SKU"} ·{" "}
                    {Object.values(line.optionValues).join(" · ")}
                  </p>
                  <p className="text-xs text-slate-500">
                    {line.quantity} × {formatPaise(line.unitPricePaise)}
                  </p>
                </div>
                <p className="font-semibold">
                  {formatPaise(line.lineTotalPaise)}
                </p>
              </div>
            ))}
          </div>
          <dl className="ml-auto mt-4 max-w-sm space-y-2 border-t pt-4 text-sm">
            {[
              ["Subtotal", data.subtotalPaise],
              ["Shipping", data.shippingPaise],
              ["Discount", -data.discountPaise],
              ["Tax", data.taxPaise],
              ["Total", data.totalPaise],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <dt>{label}</dt>
                <dd className={label === "Total" ? "font-bold" : ""}>
                  {formatPaise(value as number)}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-bold">
              <UserRound className="size-4" />
              Customer
            </h2>
            <p className="mt-3 font-medium">
              {data.deliveryAddress.recipientName}
            </p>
            <p className="text-sm text-slate-500">
              {data.deliveryAddress.phone}
            </p>
            <Link
              className="mt-3 inline-block text-sm font-semibold text-brand-700"
              to={`/admin/customers/${data.customerId}`}
            >
              Open customer profile
            </Link>
          </Card>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-bold">
              <MapPin className="size-4" />
              Delivery
            </h2>
            <address className="mt-3 text-sm not-italic leading-6 text-slate-600">
              {data.deliveryAddress.line1}
              <br />
              {data.deliveryAddress.line2 && (
                <>
                  {data.deliveryAddress.line2}
                  <br />
                </>
              )}
              {data.deliveryAddress.city}, {data.deliveryAddress.state}{" "}
              {data.deliveryAddress.postalCode}
            </address>
          </Card>
        </div>
      </div>
      <Card className="p-5">
        <h2 className="font-bold">Order timeline</h2>
        <div className="mt-4 space-y-4">
          {data.timeline.map((item) => (
            <div
              key={item._id}
              className="border-l-2 border-brand-200 pl-4 text-sm"
            >
              <p className="font-semibold">
                {item.toStatus.replaceAll("_", " ")}
              </p>
              <p className="text-xs text-slate-500">
                {item.actorRole.replaceAll("_", " ")} ·{" "}
                {new Date(item.createdAt).toLocaleString("en-IN")}
              </p>
              {item.note && <p className="mt-1 text-slate-600">{item.note}</p>}
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => void addNote(e)}
          className="mt-5 flex flex-col gap-3 border-t pt-4 sm:flex-row"
        >
          <textarea
            aria-label="Order note"
            className="min-h-20 flex-1 rounded-lg border p-3 text-sm"
            maxLength={1000}
            placeholder="Add an internal operational note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" loading={mutations.note.isPending}>
            Add note
          </Button>
        </form>
      </Card>
      <ActionDialog
        open={!!next}
        title={`${next?.replaceAll("_", " ")} order`}
        description="This server-validated, audited order transition may affect fulfillment or reserved inventory."
        confirmLabel="Confirm transition"
        danger={next === "cancelled"}
        loading={mutations.transition.isPending}
        onCancel={() => setNext(undefined)}
        onConfirm={(reason) => {
          if (!next) return;
          void mutations.transition
            .mutateAsync({ status: next, ...(reason ? { note: reason } : {}) })
            .then(() => {
              setNext(undefined);
              setNotice("Order status updated.");
            })
            .catch((error) =>
              setNotice(
                error instanceof Error ? error.message : "Transition failed",
              ),
            );
        }}
      />
    </div>
  );
}
