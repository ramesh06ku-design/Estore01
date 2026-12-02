import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSupportActions, useSupportTicket } from "./hooks";
export function SupportDetailPage() {
  const { id = "" } = useParams();
  const ticket = useSupportTicket(id);
  const actions = useSupportActions(id);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  if (ticket.isLoading) return <Skeleton className="h-96" />;
  if (ticket.isError || !ticket.data)
    return (
      <ErrorState
        title="Ticket unavailable"
        message={ticket.error?.message ?? "Ticket not found"}
        onRetry={() => void ticket.refetch()}
      />
    );
  const { ticket: info, messages, messagesTruncated } = ticket.data;
  async function reply(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 2) return;
    try {
      await actions.reply.mutateAsync(message.trim());
      setMessage("");
      setNotice("Reply added.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Reply failed");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={`${info.ticketNumber} · ${info.subject}`}
        description={`${info.category.replaceAll("_", " ")} support request`}
        breadcrumbs={[
          { label: "Support", href: "/admin/support" },
          { label: info.ticketNumber },
        ]}
        action={
          <Link to="/admin/support">
            <Button variant="secondary">
              <ArrowLeft className="size-4" />
              Back
            </Button>
          </Link>
        }
      />
      {notice && (
        <Alert variant={notice.includes("added") ? "success" : "error"}>
          {notice}
        </Alert>
      )}
      <div className="flex gap-2">
        <Badge>{info.priority}</Badge>
        <Badge>{info.status.replaceAll("_", " ")}</Badge>
      </div>
      <Card className="p-5">
        <h2 className="font-bold">Conversation</h2>
        {messagesTruncated && (
          <Alert>
            Older messages are not included in this bounded response.
          </Alert>
        )}
        <div className="mt-4 space-y-4">
          {messages.map((item) => (
            <article key={item._id} className="rounded-xl border p-4">
              <div className="flex justify-between gap-3 text-xs text-slate-500">
                <span>
                  {item.authorName ?? item.authorRole.replaceAll("_", " ")}
                </span>
                <time>{new Date(item.createdAt).toLocaleString("en-IN")}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{item.body}</p>
            </article>
          ))}
        </div>
        {info.status !== "closed" ? (
          <form
            onSubmit={(e) => void reply(e)}
            className="mt-5 space-y-3 border-t pt-4"
          >
            <textarea
              required
              minLength={2}
              maxLength={5000}
              aria-label="Support reply"
              className="min-h-28 w-full rounded-lg border p-3 text-sm"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Reply without sharing passwords, tokens or provider credentials."
            />
            <Button type="submit" loading={actions.reply.isPending}>
              Send reply
            </Button>
          </form>
        ) : (
          <Alert>This ticket is closed and cannot receive new replies.</Alert>
        )}
      </Card>
    </div>
  );
}
