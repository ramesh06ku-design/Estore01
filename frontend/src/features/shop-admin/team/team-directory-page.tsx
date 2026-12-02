import { useState } from "react";
import { UsersRound } from "lucide-react";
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
import { useAuth } from "@/services/auth/auth-provider";
import { useTeam, useTeamActions } from "./hooks";
import type { MemberRole, TeamMember } from "./types";
export function TeamDirectoryPage() {
  const { sessions } = useAuth();
  const owner = sessions.shop_member?.principal.role === "shop_owner";
  const [status, setStatus] = useState<"active" | "disabled" | undefined>(
    "active",
  );
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const [page, setPage] = useState(0);
  const team = useTeam(status, cursors[page]);
  const actions = useTeamActions();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("shop_admin");
  const [target, setTarget] = useState<TeamMember>();
  const [roleTarget, setRoleTarget] = useState<TeamMember>();
  const [message, setMessage] = useState("");
  if (!owner)
    return (
      <ErrorState
        title="Owner access required"
        message="Team management is restricted to the shop owner."
      />
    );
  async function invite(e: React.FormEvent) {
    e.preventDefault();
    try {
      await actions.invite.mutateAsync({
        email: email.trim().toLowerCase(),
        role,
      });
      setEmail("");
      setMessage(
        "Invitation created. Delivery depends on the configured development email adapter.",
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Invitation failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Team management"
        description="Owner-controlled invitations, roles and account status."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Team" },
        ]}
      />
      <Alert>
        The backend prevents privilege escalation and protects the last active
        shop owner.
      </Alert>
      {message && (
        <Alert variant={message.includes("created") ? "success" : "error"}>
          {message}
        </Alert>
      )}
      <Card className="p-5">
        <h2 className="font-bold">Invite team member</h2>
        <form
          onSubmit={(e) => void invite(e)}
          className="mt-3 grid gap-3 md:grid-cols-[1fr_14rem_auto]"
        >
          <Input
            type="email"
            required
            aria-label="Member email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@example.com"
          />
          <select
            aria-label="Invitation role"
            className="min-h-11 rounded-lg border px-3"
            value={role}
            onChange={(e) => setRole(e.target.value as MemberRole)}
          >
            <option value="shop_admin">Shop admin</option>
            <option value="shop_owner">Shop owner</option>
          </select>
          <Button type="submit" loading={actions.invite.isPending}>
            Send invitation
          </Button>
        </form>
      </Card>
      <Card className="p-4">
        <select
          aria-label="Member status"
          className="min-h-11 rounded-lg border px-3"
          value={status ?? ""}
          onChange={(e) => {
            setStatus((e.target.value || undefined) as typeof status);
            setPage(0);
            setCursors([undefined]);
          }}
        >
          <option value="">All members</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </Card>
      {team.isLoading ? (
        <Skeleton className="h-72" />
      ) : team.isError ? (
        <ErrorState
          title="Team unavailable"
          message={team.error.message}
          onRetry={() => void team.refetch()}
        />
      ) : !team.data?.items.length ? (
        <EmptyState
          icon={UsersRound}
          title="No team members"
          description="No members match this status."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[55rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {["Member", "Role", "Status", "Joined", "Actions"].map(
                    (x) => (
                      <th key={x} className="px-4 py-3">
                        {x}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {team.data.items.map((member) => (
                  <tr key={member._id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{member.displayName}</p>
                      <p className="text-xs text-slate-500">
                        {member.emailNormalized}
                      </p>
                    </td>
                    <td className="px-4">
                      <Badge>{member.role.replaceAll("_", " ")}</Badge>
                    </td>
                    <td className="px-4">
                      <Badge>{member.status}</Badge>
                    </td>
                    <td className="px-4 text-xs text-slate-500">
                      {new Date(member.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4">
                      <div className="flex gap-2">
                        {member.status === "active" && (
                          <>
                            <Button
                              variant="secondary"
                              onClick={() => setRoleTarget(member)}
                            >
                              Change role
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() => setTarget(member)}
                            >
                              Deactivate
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t p-4">
            <Button
              variant="secondary"
              disabled={!page}
              onClick={() => setPage((v) => v - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">Page {page + 1}</span>
            <Button
              variant="secondary"
              disabled={!team.data.nextCursor}
              onClick={() => {
                const c = team.data?.nextCursor;
                if (c) {
                  setCursors((v) => [...v.slice(0, page + 1), c]);
                  setPage((v) => v + 1);
                }
              }}
            >
              Next
            </Button>
          </div>
        </Card>
      )}
      <ActionDialog
        open={!!target}
        title="Deactivate team member"
        description="This immediately revokes the member's sessions. The last active owner cannot be removed."
        confirmLabel="Deactivate member"
        danger
        reasonRequired
        loading={actions.deactivate.isPending}
        onCancel={() => setTarget(undefined)}
        onConfirm={() => {
          if (target)
            void actions.deactivate
              .mutateAsync(target._id)
              .then(() => setTarget(undefined))
              .catch((e) =>
                setMessage(
                  e instanceof Error ? e.message : "Deactivation failed",
                ),
              );
        }}
      />
      <ActionDialog
        open={!!roleTarget}
        title="Change member role"
        description={`Change this member to ${roleTarget?.role === "shop_owner" ? "shop admin" : "shop owner"}. Active sessions will be revoked.`}
        confirmLabel="Change role"
        reasonRequired
        loading={actions.role.isPending}
        onCancel={() => setRoleTarget(undefined)}
        onConfirm={() => {
          if (roleTarget)
            void actions.role
              .mutateAsync({
                id: roleTarget._id,
                role:
                  roleTarget.role === "shop_owner"
                    ? "shop_admin"
                    : "shop_owner",
              })
              .then(() => setRoleTarget(undefined))
              .catch((e) =>
                setMessage(
                  e instanceof Error ? e.message : "Role change failed",
                ),
              );
        }}
      />
    </div>
  );
}
