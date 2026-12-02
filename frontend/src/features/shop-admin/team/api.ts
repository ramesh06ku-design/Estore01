import type { RequestOptions } from "@/services/api/types";
import type { MemberRole, TeamPage } from "./types";
type Request = <T>(
  domain: "shop_member",
  path: string,
  options?: RequestOptions,
) => Promise<T>;
export const teamApi = {
  list: (r: Request, status?: "active" | "disabled", cursor?: string) =>
    r<TeamPage>(
      "shop_member",
      `/tenant/members?limit=20${status ? `&status=${status}` : ""}${cursor ? `&cursor=${cursor}` : ""}`,
    ),
  invite: (r: Request, email: string, role: MemberRole) =>
    r<{
      id: string;
      email: string;
      role: MemberRole;
      status: string;
      expiresAt: string;
    }>("shop_member", "/tenant/members/invitations", {
      method: "POST",
      body: { email, role },
    }),
  role: (r: Request, id: string, role: MemberRole) =>
    r<void>("shop_member", `/tenant/members/${encodeURIComponent(id)}/role`, {
      method: "PATCH",
      body: { role },
    }),
  deactivate: (r: Request, id: string) =>
    r<void>("shop_member", `/tenant/members/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};
