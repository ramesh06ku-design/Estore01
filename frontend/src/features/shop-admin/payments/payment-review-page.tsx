import { useState } from "react";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert } from "@/components/feedback/alert";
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
  usePaymentEvidence,
  usePaymentReview,
} from "./hooks";
export function PaymentReviewPage() {
  const queue = usePaymentReview();
  const actions = usePaymentActions();
  const [selected, setSelected] = useState("");
  const evidence = usePaymentEvidence(selected);
  const [rejecting, setRejecting] = useState(false);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [notes, setNotes] = useState("");
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState("");
  const valid =
    checked &&
    Number.isInteger(Number(amount)) &&
    Number(amount) >= 0 &&
    recipient.trim().length >= 5 &&
    notes.trim().length > 0;
  async function approve() {
    if (!selected || !valid) return;
    try {
      await actions.approve.mutateAsync({
        id: selected,
        input: {
          bankReceiptChecked: true,
          verifiedAmountPaise: Number(amount),
          verifiedRecipient: recipient.trim().toLowerCase(),
          notes: notes.trim(),
        },
      });
      setNotice("Payment approved from independently verified bank receipt.");
      setSelected("");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Approval failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Direct UPI verification"
        description="Customer UTRs and screenshots are unverified evidence until matched against the shop's bank receipt."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Payments", href: "/admin/payments" },
          { label: "Review" },
        ]}
        action={
          <Link to="/admin/payments">
            <Button variant="secondary">
              <ArrowLeft className="size-4" />
              Payments
            </Button>
          </Link>
        }
      />
      <Alert variant="info">
        <AlertTriangle className="size-4" />
        Never approve from a screenshot or UTR alone. Check the actual recipient
        account, exact amount and bank receipt first.
      </Alert>
      {notice && (
        <Alert variant={notice.includes("approved") ? "success" : "error"}>
          {notice}
        </Alert>
      )}
      {queue.isLoading ? (
        <Skeleton className="h-72" />
      ) : queue.isError ? (
        <ErrorState
          title="Review queue unavailable"
          message={queue.error.message}
          onRetry={() => void queue.refetch()}
        />
      ) : !queue.data?.length ? (
        <EmptyState
          icon={ShieldCheck}
          title="Review queue is clear"
          description="No Direct UPI evidence is awaiting manual verification."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]">
          <Card className="overflow-hidden">
            <div className="divide-y">
              {queue.data.map((x) => (
                <button
                  type="button"
                  onClick={() => {
                    setSelected(x._id);
                    setAmount(String(x.amountPaise));
                    setRecipient(x.upiSnapshot?.upiId ?? "");
                    setNotes("");
                    setChecked(false);
                  }}
                  key={x._id}
                  className="block w-full p-4 text-left hover:bg-slate-50"
                >
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="font-semibold">Order {x.orderId}</p>
                      <p className="text-xs text-slate-500">
                        UTR: {x.manualUtr ?? "Screenshot only"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatPaise(x.amountPaise)}</p>
                      <Badge>evidence submitted</Badge>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
          <Card className="p-5">
            {!selected ? (
              <p className="text-sm text-slate-500">
                Select evidence to review.
              </p>
            ) : evidence.isLoading ? (
              <Skeleton className="h-64" />
            ) : evidence.isError ? (
              <ErrorState
                title="Evidence unavailable"
                message={evidence.error.message}
              />
            ) : (
              evidence.data && (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs uppercase text-slate-500">
                      Customer-submitted UTR
                    </p>
                    <p className="font-mono font-semibold">
                      {evidence.data.utr ?? "Not supplied"}
                    </p>
                  </div>
                  {evidence.data.proofDeliveryUrl && (
                    <a
                      className="inline-block font-semibold text-brand-700"
                      href={evidence.data.proofDeliveryUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open submitted screenshot
                    </a>
                  )}
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    This evidence does not prove receipt. Enter values read from
                    the actual bank record.
                  </p>
                  <Input
                    aria-label="Verified amount in paise"
                    type="number"
                    min="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Verified amount (paise)"
                  />
                  <Input
                    aria-label="Verified recipient UPI ID"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="Verified recipient UPI ID"
                  />
                  <textarea
                    aria-label="Verification notes"
                    className="min-h-24 w-full rounded-lg border p-3 text-sm"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={1000}
                    placeholder="Bank receipt and reconciliation notes"
                  />
                  <label className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setChecked(e.target.checked)}
                    />
                    I independently checked the bank receipt.
                  </label>
                  <div className="flex gap-2">
                    <Button
                      disabled={!valid}
                      loading={actions.approve.isPending}
                      onClick={() => void approve()}
                    >
                      Approve receipt
                    </Button>
                    <Button variant="danger" onClick={() => setRejecting(true)}>
                      Reject
                    </Button>
                  </div>
                </div>
              )
            )}
          </Card>
        </div>
      )}
      <ActionDialog
        open={rejecting}
        title="Reject submitted evidence"
        description="Reject only with a clear reason. The order will remain unpaid and the decision is audited."
        confirmLabel="Reject evidence"
        danger
        reasonRequired
        loading={actions.reject.isPending}
        onCancel={() => setRejecting(false)}
        onConfirm={(reason) => {
          if (selected && reason)
            void actions.reject
              .mutateAsync({ id: selected, notes: reason })
              .then(() => {
                setRejecting(false);
                setSelected("");
                setNotice("Evidence rejected with an audit reason.");
              });
        }}
      />
    </div>
  );
}
