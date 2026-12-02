import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ActionDialog } from "@/features/platform/shops/action-dialog";
import { formatPaise } from "../catalog/money";
import { useReturn, useReturnActions, useReturnRefunds } from "./hooks";
import type { InspectionInput, ReturnStatus } from "./types";
type Dialog = {
  kind: "approve" | "reject" | "transition";
  status?: ReturnStatus;
};
export function ReturnDetailPage() {
  const { id = "" } = useParams();
  const detail = useReturn(id);
  const refunds = useReturnRefunds(id);
  const actions = useReturnActions(id);
  const [dialog, setDialog] = useState<Dialog>();
  const [notice, setNotice] = useState("");
  const [inspection, setInspection] = useState<
    Record<
      string,
      {
        condition: "resellable" | "damaged" | "missing_parts" | "rejected";
        disposition:
          "restock" | "damaged_stock" | "non_resellable" | "return_to_customer";
      }
    >
  >({});
  const [refundMode, setRefundMode] = useState<"gateway" | "direct_upi">(
    "gateway",
  );
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [checked, setChecked] = useState(false);
  const ceiling = useMemo(
    () =>
      detail.data?.items.reduce(
        (s, x) => s + x.quantity * x.unitPricePaise,
        0,
      ) ?? 0,
    [detail.data],
  );
  if (detail.isLoading) return <Skeleton className="h-96" />;
  if (detail.isError || !detail.data)
    return (
      <ErrorState
        title="Return unavailable"
        message={detail.error?.message ?? "Return not found"}
        onRetry={() => void detail.refetch()}
      />
    );
  const x = detail.data;
  const transitionOptions: Partial<Record<ReturnStatus, ReturnStatus[]>> = {
    requested: ["under_review"],
    approved: ["received"],
    received: ["inspection_pending"],
    inspected: ["closed"],
    refunded: ["closed"],
  };
  async function inspect() {
    const input: InspectionInput = {
      items: x.items.map((item) => {
        const choice = inspection[item._id] ?? {
          condition: "resellable" as const,
          disposition: "restock" as const,
        };
        return {
          returnItemId: item._id,
          quantity: item.quantity,
          ...choice,
          evidence: [],
        };
      }),
    };
    try {
      await actions.inspect.mutateAsync(input);
      setNotice(
        "Return inspection recorded and inventory disposition applied transactionally.",
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Inspection failed");
    }
  }
  async function refund() {
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 1) return;
    const idempotencyKey = `admin-${id}-${Date.now()}`;
    try {
      if (refundMode === "gateway")
        await actions.gatewayRefund.mutateAsync({
          amountPaise: value,
          idempotencyKey,
        });
      else {
        if (
          !checked ||
          reference.trim().length < 6 ||
          !evidence.trim() ||
          refundNote.trim().length < 2
        )
          return;
        await actions.manualRefund.mutateAsync({
          amountPaise: value,
          idempotencyKey,
          reference: reference.trim(),
          evidenceReference: evidence.trim(),
          bankReceiptChecked: true,
          notes: refundNote.trim(),
        });
      }
      setNotice(
        refundMode === "gateway"
          ? "Gateway refund request initiated."
          : "Direct UPI refund recorded from independently verified bank evidence.",
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Refund failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={`Return ${x._id.slice(-8)}`}
        description={`${x.reason} · requested ${new Date(x.createdAt).toLocaleString("en-IN")}`}
        breadcrumbs={[
          { label: "Returns", href: "/admin/returns" },
          { label: x._id.slice(-8) },
        ]}
        action={
          <Link to="/admin/returns">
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
            notice.includes("failed") ||
            notice.includes("Unable") ||
            notice.includes("exceed")
              ? "error"
              : "success"
          }
        >
          {notice}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge>{x.status.replaceAll("_", " ")}</Badge>
        <Badge>{x.refundStatus.replaceAll("_", " ")}</Badge>
        {["requested", "under_review"].includes(x.status) && (
          <>
            <Button onClick={() => setDialog({ kind: "approve" })}>
              Approve
            </Button>
            <Button
              variant="danger"
              onClick={() => setDialog({ kind: "reject" })}
            >
              Reject
            </Button>
          </>
        )}
        {(transitionOptions[x.status] ?? []).map((status) => (
          <Button
            variant="secondary"
            key={status}
            onClick={() => setDialog({ kind: "transition", status })}
          >
            {status.replaceAll("_", " ")}
          </Button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-bold">Customer request</h2>
          <p className="mt-3 text-sm">
            {x.description ?? "No additional description."}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Order{" "}
            <Link className="text-brand-700" to={`/admin/orders/${x.orderId}`}>
              {x.orderId}
            </Link>
          </p>
          {x.decision?.outcome && (
        <div className="mt-4">
          <Alert>Decision: {x.decision.outcome} — {x.decision.reason}</Alert>
        </div>
          )}
          <h3 className="mt-5 font-semibold">Returned products</h3>
          <div className="mt-2 divide-y">
            {x.items.map((item) => (
              <div
                key={item._id}
                className="flex justify-between gap-3 py-3 text-sm"
              >
                <span>
                  {item.name}
                  <small className="block text-slate-500">
                    {item.sku ?? "No SKU"} · {item.condition}
                  </small>
                </span>
                <span className="text-right">
                  {item.quantity} × {formatPaise(item.unitPricePaise)}
                  <small className="block text-slate-500">
                    {item.disposition}
                  </small>
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Returned-item ceiling: {formatPaise(ceiling)}. The server separately
            enforces remaining captured and previously refunded amounts.
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-bold">Refund history</h2>
          <div className="mt-3 space-y-3">
            {(refunds.data ?? []).map((r) => (
              <div key={r._id} className="rounded-lg border p-3 text-sm">
                <div className="flex justify-between">
                  <strong>{formatPaise(r.amountPaise)}</strong>
                  <Badge>{r.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {r.provider} ·{" "}
                  {r.providerRefundId ??
                    r.manualReference ??
                    "pending reference"}
                </p>
                {r.failureMessage && (
                  <p className="text-xs text-red-700">{r.failureMessage}</p>
                )}
              </div>
            ))}
            {refunds.data?.length === 0 && (
              <p className="text-sm text-slate-500">No refunds recorded.</p>
            )}
          </div>
        </Card>
      </div>
      {["received", "inspection_pending"].includes(x.status) && (
        <Card className="p-5">
          <h2 className="font-bold">Inspect all returned items</h2>
          <p className="mt-1 text-sm text-slate-500">
            Inventory changes are applied by the backend transaction only after
            every item is classified.
          </p>
          <div className="mt-4 space-y-3">
            {x.items.map((item) => {
              const choice = inspection[item._id] ?? {
                condition: "resellable",
                disposition: "restock",
              };
              return (
                <div
                  className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_12rem_13rem]"
                  key={item._id}
                >
                  <span className="font-medium">
                    {item.name} × {item.quantity}
                  </span>
                  <select
                    aria-label={`Condition for ${item.name}`}
                    className="min-h-11 rounded-lg border px-3"
                    value={choice.condition}
                    onChange={(e) =>
                      setInspection((v) => ({
                        ...v,
                        [item._id]: {
                          ...choice,
                          condition: e.target.value as typeof choice.condition,
                        },
                      }))
                    }
                  >
                    {["resellable", "damaged", "missing_parts", "rejected"].map(
                      (v) => (
                        <option key={v}>{v}</option>
                      ),
                    )}
                  </select>
                  <select
                    aria-label={`Disposition for ${item.name}`}
                    className="min-h-11 rounded-lg border px-3"
                    value={choice.disposition}
                    onChange={(e) =>
                      setInspection((v) => ({
                        ...v,
                        [item._id]: {
                          ...choice,
                          disposition: e.target
                            .value as typeof choice.disposition,
                        },
                      }))
                    }
                  >
                    {[
                      "restock",
                      "damaged_stock",
                      "non_resellable",
                      "return_to_customer",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          <Button
            className="mt-4"
            loading={actions.inspect.isPending}
            onClick={() => void inspect()}
          >
            Record inspection
          </Button>
        </Card>
      )}
      {x.status === "inspected" && (
        <Card className="p-5">
          <h2 className="font-bold">Issue eligible refund</h2>
          <p className="mt-1 text-sm text-slate-500">
            Provider availability and all refund limits are enforced by the
            backend.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <select
              aria-label="Refund method"
              className="min-h-11 rounded-lg border px-3"
              value={refundMode}
              onChange={(e) =>
                setRefundMode(e.target.value as typeof refundMode)
              }
            >
              <option value="gateway">Original gateway</option>
              <option value="direct_upi">Direct UPI manual record</option>
            </select>
            <Input
              aria-label="Refund amount in paise"
              type="number"
              min="1"
              max={ceiling}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount in paise"
            />
            {refundMode === "direct_upi" && (
              <>
                <Input
                  aria-label="Refund bank reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Bank refund reference"
                />
                <Input
                  aria-label="Refund evidence reference"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="Evidence storage reference"
                />
                <textarea
                  aria-label="Refund verification notes"
                  className="min-h-20 rounded-lg border p-3 text-sm md:col-span-2"
                  value={refundNote}
                  onChange={(e) => setRefundNote(e.target.value)}
                  placeholder="Bank receipt verification notes"
                />
                <label className="flex gap-2 text-sm md:col-span-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  I independently checked the outgoing bank receipt.
                </label>
              </>
            )}
          </div>
          <Button
            className="mt-4"
            loading={
              actions.gatewayRefund.isPending || actions.manualRefund.isPending
            }
            onClick={() => void refund()}
          >
            Confirm refund operation
          </Button>
        </Card>
      )}
      <ActionDialog
        open={!!dialog}
        title={
          dialog?.kind === "transition"
            ? `Mark ${dialog.status?.replaceAll("_", " ")}`
            : `${dialog?.kind} return`
        }
        description="This server-validated operation is audited and may affect return eligibility or downstream inventory."
        confirmLabel="Confirm action"
        danger={dialog?.kind === "reject"}
        reasonRequired
        loading={actions.decide.isPending || actions.transition.isPending}
        onCancel={() => setDialog(undefined)}
        onConfirm={(reason) => {
          if (!dialog || !reason) return;
          const promise =
            dialog.kind === "transition" && dialog.status
              ? actions.transition.mutateAsync({
                  status: dialog.status,
                  note: reason,
                })
              : actions.decide.mutateAsync({
                  decision: dialog.kind === "approve" ? "approved" : "rejected",
                  reason,
                });
          void promise
            .then(() => {
              setDialog(undefined);
              setNotice("Return status updated.");
            })
            .catch((e) =>
              setNotice(e instanceof Error ? e.message : "Action failed"),
            );
        }}
      />
    </div>
  );
}
