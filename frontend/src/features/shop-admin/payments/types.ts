export type PaymentMethod = "cashfree_upi" | "direct_upi" | "razorpay";
export type PaymentAttemptStatus =
  | "initiating"
  | "pending"
  | "requires_review"
  | "succeeded"
  | "failed"
  | "rejected"
  | "manual_resolution";
export interface PaymentAttempt {
  _id: string;
  orderId: string;
  customerId: string;
  method: PaymentMethod;
  provider: string;
  status: PaymentAttemptStatus;
  amountPaise: number;
  currency: "INR";
  manualUtr?: string;
  proofSubmittedAt?: string;
  createdAt: string;
  updatedAt: string;
  upiSnapshot?: { upiId?: string; payeeName?: string };
}
export interface PaymentEvidence {
  id: string;
  utr?: string;
  proofDeliveryUrl?: string;
  proofMimeType?: string;
  proofBytes?: number;
  amountPaise: number;
  upiSnapshot?: { upiId?: string; payeeName?: string };
}
export interface PaymentTransaction {
  _id: string;
  orderId: string;
  attemptId: string;
  provider: string;
  providerTransactionId: string;
  type:
    | "payment_success"
    | "payment_failure"
    | "manual_approval"
    | "manual_rejection";
  amountPaise: number;
  currency: "INR";
  occurredAt: string;
  createdAt: string;
}
export interface PaymentException {
  _id: string;
  orderId?: string;
  attemptId?: string;
  type: string;
  status: "open" | "retrying" | "resolved" | "dead_letter";
  details: Record<string, unknown>;
  resolutionNote?: string;
  createdAt: string;
}
