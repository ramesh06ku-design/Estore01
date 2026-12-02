import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useOrder } from "../orders/hooks";
import { useShipmentActions } from "./hooks";
export function ShipmentCreatePage() {
  const [params] = useSearchParams();
  const orderId = params.get("orderId") ?? "";
  const order = useOrder(orderId);
  const actions = useShipmentActions();
  const navigate = useNavigate();
  const [type, setType] = useState<"manual_delivery" | "store_pickup">(
    "manual_delivery",
  );
  const [courier, setCourier] = useState("");
  const [awb, setAwb] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  if (!orderId)
    return (
      <ErrorState
        title="Order required"
        message="Open an eligible paid order and choose Create shipment."
      />
    );
  if (order.isLoading) return <Skeleton className="h-96" />;
  if (order.isError || !order.data)
    return (
      <ErrorState
        title="Order unavailable"
        message={order.error?.message ?? "Order not found"}
      />
    );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!order.data) return;
    const items = order.data.lines.flatMap((line) => {
      const quantity = quantities[line._id] ?? line.quantity;
      return quantity > 0 ? [{ orderLineId: line._id, quantity }] : [];
    });
    if (!items.length) {
      setError("Select at least one item quantity.");
      return;
    }
    try {
      const created = await actions.create.mutateAsync({
        orderId,
        fulfillmentType: type,
        items,
        ...(type === "manual_delivery"
          ? {
              courierName: courier.trim(),
              ...(awb.trim() ? { awbNumber: awb.trim() } : {}),
            }
          : {}),
      });
      void navigate(`/admin/shipments/${created._id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Shipment creation failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Create shipment"
        description={`Fulfill ${order.data.orderNumber}. The server permits only paid, eligible quantities.`}
        breadcrumbs={[
          { label: "Orders", href: "/admin/orders" },
          { label: order.data.orderNumber, href: `/admin/orders/${orderId}` },
          { label: "Create shipment" },
        ]}
        action={
          <Link to={`/admin/orders/${orderId}`}>
            <Button variant="secondary">
              <ArrowLeft className="size-4" />
              Order
            </Button>
          </Link>
        }
      />
      {error && <Alert variant="error">{error}</Alert>}
      <Card className="p-5">
        <form className="space-y-5" onSubmit={(e) => void submit(e)}>
          <label className="block text-sm font-medium">
            Fulfillment type
            <select
              className="mt-1 min-h-11 w-full rounded-lg border px-3"
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
            >
              <option value="manual_delivery">Manual delivery</option>
              <option value="store_pickup">Store pickup</option>
            </select>
          </label>
          {type === "manual_delivery" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                aria-label="Courier name"
                required
                placeholder="Courier name"
                value={courier}
                onChange={(e) => setCourier(e.target.value)}
              />
              <Input
                aria-label="AWB number"
                placeholder="AWB / tracking number (optional)"
                value={awb}
                onChange={(e) => setAwb(e.target.value)}
              />
            </div>
          )}
          <div>
            <h2 className="font-bold">Shipment quantities</h2>
            <div className="mt-3 divide-y rounded-lg border">
              {order.data.lines.map((line) => (
                <label
                  key={line._id}
                  className="grid grid-cols-[1fr_6rem] items-center gap-3 p-3 text-sm"
                >
                  <span>
                    <strong>{line.name}</strong>
                    <small className="block text-slate-500">
                      Ordered {line.quantity} · {line.sku ?? "No SKU"}
                    </small>
                  </span>
                  <Input
                    aria-label={`Quantity for ${line.name}`}
                    type="number"
                    min="0"
                    max={line.quantity}
                  value={quantities[line._id] ?? line.quantity}
                    onChange={(e) =>
                      setQuantities((v) => ({
                        ...v,
                        [line._id]: Number(e.target.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>
          <Button type="submit" loading={actions.create.isPending}>
            Create audited shipment
          </Button>
        </form>
      </Card>
    </div>
  );
}
