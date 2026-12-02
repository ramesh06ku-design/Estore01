import type { RequestOptions } from "@/services/api/types";
import type {
  InspectionInput,
  Refund,
  ReturnDetail,
  ReturnFilters,
  ReturnPage,
  ReturnStatus,
} from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
const query = (v: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(v).flatMap(([k, x]) =>
      x === undefined ? [] : [[k, String(x)]],
    ),
  ).toString();
export const returnsApi = {
  list: (r: Request, f: ReturnFilters, cursor?: string) =>
    r<ReturnPage>(
      "shop_member",
      `/tenant/admin/returns?${query({ ...f, cursor })}`,
    ),
  detail: (r: Request, id: string) =>
    r<ReturnDetail>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}`,
    ),
  refunds: (r: Request, id: string) =>
    r<Refund[]>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/refunds`,
    ),
  refundHistory: (r: Request, limit = 100) =>
    r<Refund[]>(
      "shop_member",
      `/tenant/admin/returns/refunds/history?limit=${limit}`,
    ),
  decide: (
    r: Request,
    id: string,
    decision: "approved" | "rejected",
    reason: string,
  ) =>
    r<ReturnDetail>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/decision`,
      { method: "POST", body: { decision, reason } },
    ),
  transition: (r: Request, id: string, status: ReturnStatus, note: string) =>
    r<ReturnDetail>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/status`,
      { method: "PATCH", body: { status, note } },
    ),
  inspect: (r: Request, id: string, input: InspectionInput) =>
    r<ReturnDetail>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/inspection`,
      { method: "POST", body: input },
    ),
  gatewayRefund: (
    r: Request,
    id: string,
    amountPaise: number,
    idempotencyKey: string,
  ) =>
    r<Refund>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/refunds/gateway`,
      { method: "POST", body: { amountPaise, idempotencyKey } },
    ),
  manualRefund: (
    r: Request,
    id: string,
    input: {
      amountPaise: number;
      idempotencyKey: string;
      reference: string;
      evidenceReference: string;
      bankReceiptChecked: true;
      notes: string;
    },
  ) =>
    r<Refund>(
      "shop_member",
      `/tenant/admin/returns/${encodeURIComponent(id)}/refunds/direct-upi`,
      { method: "POST", body: input },
    ),
};
