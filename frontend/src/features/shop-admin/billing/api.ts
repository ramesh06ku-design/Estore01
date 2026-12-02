import type { RequestOptions } from "@/services/api/types";
import type { BillingOverview, InvoicePage, LedgerPage } from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
export const shopBillingApi = {
  overview: (r: Request) =>
    r<BillingOverview>("shop_member", "/tenant/admin/billing/overview"),
  ledger: (r: Request, cursor?: string) =>
    r<LedgerPage>(
      "shop_member",
      `/tenant/admin/billing/ledger?limit=20${cursor ? `&cursor=${cursor}` : ""}`,
    ),
  invoices: (r: Request, cursor?: string) =>
    r<InvoicePage>(
      "shop_member",
      `/tenant/admin/billing/invoices?limit=20${cursor ? `&cursor=${cursor}` : ""}`,
    ),
};
