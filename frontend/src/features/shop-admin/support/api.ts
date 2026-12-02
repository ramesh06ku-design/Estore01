import type { RequestOptions } from "@/services/api/types";
import type {
  Ticket,
  TicketCategory,
  TicketDetail,
  TicketFilters,
  TicketPage,
  TicketPriority,
  TicketMessage,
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
export const supportApi = {
  list: (r: Request, f: TicketFilters, cursor?: string) =>
    r<TicketPage>(
      "shop_member",
      `/tenant/admin/support?${query({ ...f, cursor })}`,
    ),
  detail: (r: Request, id: string) =>
    r<TicketDetail>(
      "shop_member",
      `/tenant/admin/support/${encodeURIComponent(id)}`,
    ),
  create: (
    r: Request,
    input: {
      subject: string;
      category: TicketCategory;
      priority: TicketPriority;
      message: string;
    },
  ) =>
    r<Ticket>("shop_member", "/tenant/admin/support", {
      method: "POST",
      body: input,
    }),
  reply: (r: Request, id: string, message: string) =>
    r<TicketMessage>(
      "shop_member",
      `/tenant/admin/support/${encodeURIComponent(id)}/messages`,
      { method: "POST", body: { message } },
    ),
};
