import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Headphones } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSupportActions, useSupportTickets } from "./hooks";
import type {
  TicketCategory,
  TicketFilters,
  TicketPriority,
  TicketStatus,
} from "./types";
export function SupportDirectoryPage() {
  const [draft, setDraft] = useState({
    search: "",
    status: "",
    priority: "",
    category: "",
  });
  const [filters, setFilters] = useState<TicketFilters>({ limit: 20 });
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const [page, setPage] = useState(0);
  const tickets = useSupportTickets(filters, cursors[page]);
  const actions = useSupportActions();
  const navigate = useNavigate();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("technical");
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  function apply(e: React.FormEvent) {
    e.preventDefault();
    setFilters({
      limit: 20,
      ...(draft.search.trim().length >= 2
        ? { search: draft.search.trim() }
        : {}),
      ...(draft.status ? { status: draft.status as TicketStatus } : {}),
      ...(draft.priority ? { priority: draft.priority as TicketPriority } : {}),
      ...(draft.category ? { category: draft.category as TicketCategory } : {}),
    });
    setPage(0);
    setCursors([undefined]);
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const ticket = await actions.create.mutateAsync({
        subject: subject.trim(),
        category,
        priority,
        message: message.trim(),
      });
      void navigate(`/admin/support/${ticket._id}`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Ticket creation failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Support"
        description="Tenant-scoped support requests and conversation history."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Support" },
        ]}
      />
      {notice && <Alert variant="error">{notice}</Alert>}
      <Card className="p-5">
        <h2 className="font-bold">Create support ticket</h2>
        <form onSubmit={(e) => void create(e)} className="mt-3 space-y-3">
          <Input
            required
            minLength={5}
            maxLength={200}
            aria-label="Ticket subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="How can the platform team help?"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Ticket category"
              className="min-h-11 rounded-lg border px-3"
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
            >
              {[
                "technical",
                "account",
                "billing_question",
                "shipping",
                "other",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Ticket priority"
              className="min-h-11 rounded-lg border px-3"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
            >
              {["low", "normal", "high"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <textarea
            required
            minLength={2}
            maxLength={5000}
            aria-label="Ticket message"
            className="min-h-28 w-full rounded-lg border p-3 text-sm"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe the issue without including passwords, tokens or payment credentials."
          />
          <Button type="submit" loading={actions.create.isPending}>
            Create ticket
          </Button>
        </form>
      </Card>
      <Card className="p-4">
        <form
          onSubmit={apply}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-5"
        >
          <Input
            aria-label="Search tickets"
            value={draft.search}
            onChange={(e) =>
              setDraft((v) => ({ ...v, search: e.target.value }))
            }
            placeholder="Ticket number or subject"
          />
          <select
            aria-label="Ticket status"
            className="min-h-11 rounded-lg border px-3"
            value={draft.status}
            onChange={(e) =>
              setDraft((v) => ({ ...v, status: e.target.value }))
            }
          >
            <option value="">All statuses</option>
            {[
              "open",
              "in_progress",
              "waiting_on_shop",
              "resolved",
              "closed",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Ticket priority filter"
            className="min-h-11 rounded-lg border px-3"
            value={draft.priority}
            onChange={(e) =>
              setDraft((v) => ({ ...v, priority: e.target.value }))
            }
          >
            <option value="">All priorities</option>
            {["low", "normal", "high"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Ticket category filter"
            className="min-h-11 rounded-lg border px-3"
            value={draft.category}
            onChange={(e) =>
              setDraft((v) => ({ ...v, category: e.target.value }))
            }
          >
            <option value="">All categories</option>
            {[
              "technical",
              "account",
              "billing_question",
              "shipping",
              "other",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Button type="submit">Apply</Button>
        </form>
      </Card>
      {tickets.isLoading ? (
        <Skeleton className="h-72" />
      ) : tickets.isError ? (
        <ErrorState
          title="Support unavailable"
          message={tickets.error.message}
          onRetry={() => void tickets.refetch()}
        />
      ) : !tickets.data?.items.length ? (
        <EmptyState
          icon={Headphones}
          title="No support tickets"
          description="No tickets match the current filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y">
            {tickets.data.items.map((ticket) => (
              <Link
                key={ticket._id}
                to={`/admin/support/${ticket._id}`}
                className="flex flex-col justify-between gap-3 p-4 hover:bg-slate-50 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold text-brand-700">
                    {ticket.ticketNumber} · {ticket.subject}
                  </p>
                  <p className="text-xs text-slate-500">
                    {ticket.category.replaceAll("_", " ")} ·{" "}
                    {ticket.messageCount} messages · updated{" "}
                    {new Date(ticket.lastMessageAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge>{ticket.priority}</Badge>
                  <Badge>{ticket.status.replaceAll("_", " ")}</Badge>
                </div>
              </Link>
            ))}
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
              disabled={!tickets.data.nextCursor}
              onClick={() => {
                const c = tickets.data?.nextCursor;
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
    </div>
  );
}
