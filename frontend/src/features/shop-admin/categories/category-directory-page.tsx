import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Tags } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCatalogMutations, useCategories } from "../catalog/hooks";
export function CategoryDirectoryPage() {
  const [status, setStatus] = useState("active");
  const q = useCategories({ limit: 100, ...(status && { status }) });
  const m = useCatalogMutations();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
        description="Organize the tenant catalog without cascading product deletion."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Categories" },
        ]}
        action={
          <Link to="/admin/categories/new">
            <Button>
              <Plus className="size-4" />
              New category
            </Button>
          </Link>
        }
      />
      <Card className="p-4">
        <label className="text-sm">
          Status{" "}
          <select
            className="ml-2 min-h-10 rounded-lg border px-3"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="">All</option>
          </select>
        </label>
      </Card>
      {q.isError ? (
        <ErrorState
          title="Categories unavailable"
          message={q.error.message}
          onRetry={() => void q.refetch()}
        />
      ) : !q.data?.items.length ? (
        <EmptyState
          icon={Tags}
          title="No categories found"
          description="Create a category or change the status filter."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {["Category", "Slug", "Parent", "Status", "Actions"].map(
                    (x) => (
                      <th className="px-4 py-3" key={x}>
                        {x}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {q.data.items.map((c) => (
                  <tr key={c._id}>
                    <td className="px-4 py-3 font-semibold">
                      {c.name}
                      <p className="text-xs font-normal text-slate-500">
                        {c.description || "No description"}
                      </p>
                    </td>
                    <td className="px-4">{c.slug}</td>
                    <td className="px-4">
                      {q.data.items.find((x) => x._id === c.parentId)?.name ??
                        "—"}
                    </td>
                    <td className="px-4">
                      <Badge>{c.status}</Badge>
                    </td>
                    <td className="px-4">
                      <div className="flex gap-2">
                        <Link to={`/admin/categories/${c._id}/edit`}>
                          <Button variant="secondary">Edit</Button>
                        </Link>
                        {c.status === "active" && (
                          <Button
                            variant="danger"
                            onClick={() =>
                              confirm(
                                "Archive this category? Products and child categories must be removed first.",
                              ) && void m.archiveCategory.mutateAsync(c._id)
                            }
                          >
                            Archive
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
