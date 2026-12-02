import type { RequestOptions } from "@/services/api/types";
import type {
  CreateShipmentInput,
  Shipment,
  ShipmentDetail,
  ShipmentFilters,
  ShipmentPage,
  ShipmentStatus,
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
export const shipmentsApi = {
  list: (r: Request, f: ShipmentFilters, cursor?: string) =>
    r<ShipmentPage>(
      "shop_member",
      `/tenant/admin/shipments?${query({ ...f, cursor })}`,
    ),
  detail: (r: Request, id: string) =>
    r<ShipmentDetail>(
      "shop_member",
      `/tenant/admin/shipments/${encodeURIComponent(id)}`,
    ),
  create: (r: Request, input: CreateShipmentInput) =>
    r<Shipment>("shop_member", "/tenant/admin/shipments", {
      method: "POST",
      body: input,
    }),
  transition: (
    r: Request,
    id: string,
    status: ShipmentStatus,
    publicMessage: string,
  ) =>
    r<Shipment>(
      "shop_member",
      `/tenant/admin/shipments/${encodeURIComponent(id)}/status`,
      { method: "PATCH", body: { status, publicMessage } },
    ),
  note: (r: Request, id: string, note: string) =>
    r<void>(
      "shop_member",
      `/tenant/admin/shipments/${encodeURIComponent(id)}/notes`,
      { method: "POST", body: { note } },
    ),
};
