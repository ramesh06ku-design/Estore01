import type { RequestOptions } from "@/services/api/types";
import type {
  PaymentAttempt,
  PaymentEvidence,
  PaymentException,
  PaymentTransaction,
} from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
export const paymentsApi = {
  transactions: (r: Request, limit = 100) =>
    r<PaymentTransaction[]>(
      "shop_member",
      `/tenant/admin/payments/transactions?limit=${limit}`,
    ),
  queue: (r: Request, limit = 100) =>
    r<PaymentAttempt[]>(
      "shop_member",
      `/tenant/admin/payments/direct-upi/queue?limit=${limit}`,
    ),
  evidence: (r: Request, id: string) =>
    r<PaymentEvidence>(
      "shop_member",
      `/tenant/admin/payments/attempts/${encodeURIComponent(id)}/evidence`,
    ),
  approve: (
    r: Request,
    id: string,
    input: {
      bankReceiptChecked: true;
      verifiedAmountPaise: number;
      verifiedRecipient: string;
      notes: string;
    },
  ) =>
    r<PaymentAttempt>(
      "shop_member",
      `/tenant/admin/payments/attempts/${encodeURIComponent(id)}/approve`,
      { method: "POST", body: input },
    ),
  reject: (r: Request, id: string, notes: string) =>
    r<PaymentAttempt>(
      "shop_member",
      `/tenant/admin/payments/attempts/${encodeURIComponent(id)}/reject`,
      { method: "POST", body: { notes } },
    ),
  exceptions: (r: Request, limit = 100) =>
    r<PaymentException[]>(
      "shop_member",
      `/tenant/admin/payments/exceptions?limit=${limit}`,
    ),
  resolve: (r: Request, id: string, note: string) =>
    r<PaymentException>(
      "shop_member",
      `/tenant/admin/payments/exceptions/${encodeURIComponent(id)}/resolve`,
      { method: "POST", body: { note } },
    ),
};
