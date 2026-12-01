import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/navigation/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/services/api/client";
import { useCatalogMutations, useCategories } from "../catalog/hooks";
import { MediaManager } from "../media/media-manager";
import { useUnsavedChanges } from "../shared/use-unsaved-changes";
import {
  categoryFormSchema,
  type CategoryFormValues,
} from "../catalog/validation";
export function CategoryFormPage() {
  const { id } = useParams();
  const q = useCategories({ limit: 100 });
  const current = q.data?.items.find((x) => x._id === id);
  const m = useCatalogMutations();
  const nav = useNavigate();
  const f = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    values: {
      name: current?.name ?? "",
      slug: current?.slug ?? "",
      description: current?.description ?? "",
      parentId: current?.parentId ?? "",
      sortOrder: current?.sortOrder ?? 0,
    },
  });
  useUnsavedChanges(f.formState.isDirty);
  async function submit(v: CategoryFormValues) {
    try {
      const input = {
        name: v.name,
        slug: v.slug,
        description: v.description || undefined,
        parentId: v.parentId || null,
        sortOrder: v.sortOrder,
      };
      if (id) await m.updateCategory.mutateAsync({ id, input });
      else await m.createCategory.mutateAsync(input);
      void nav("/admin/categories");
    } catch (e) {
      f.setError("root", {
        message: e instanceof ApiError ? e.message : "Unable to save category",
      });
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={id ? "Edit category" : "New category"}
        description="Slugs are unique per shop; hierarchy cycles are rejected by the server."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Categories", href: "/admin/categories" },
          { label: id ? "Edit" : "New" },
        ]}
      />
      <Card className="p-5">
        <form
          className="grid gap-5 sm:grid-cols-2"
          onSubmit={(event) => void f.handleSubmit(submit)(event)}
        >
          {f.formState.errors.root?.message && (
            <div className="sm:col-span-2">
              <Alert variant="error">{f.formState.errors.root.message}</Alert>
            </div>
          )}
          <FormField
            id="category-name"
            label="Name"
            error={f.formState.errors.name?.message}
          >
            <Input id="category-name" {...f.register("name")} />
          </FormField>
          <FormField
            id="category-slug"
            label="Slug"
            error={f.formState.errors.slug?.message}
          >
            <Input id="category-slug" {...f.register("slug")} />
          </FormField>
          <FormField id="category-parent" label="Parent category">
            <select
              id="category-parent"
              className="min-h-11 w-full rounded-lg border px-3"
              {...f.register("parentId")}
            >
              <option value="">No parent</option>
              {q.data?.items
                .filter((x) => x._id !== id && x.status === "active")
                .map((x) => (
                  <option value={x._id} key={x._id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </FormField>
          <FormField
            id="sortOrder"
            label="Sort order"
            error={f.formState.errors.sortOrder?.message}
          >
            <Input id="sortOrder" type="number" {...f.register("sortOrder", { valueAsNumber: true })} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              id="category-description"
              label="Description"
              error={f.formState.errors.description?.message}
            >
              <textarea
                id="category-description"
                className="min-h-28 w-full rounded-lg border p-3"
                {...f.register("description")}
              />
            </FormField>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button
              type="submit"
              loading={m.createCategory.isPending || m.updateCategory.isPending}
            >
              Save category
            </Button>
          </div>
        </form>
      </Card>
      {id && current && <Card className="p-5"><h2 className="font-bold">Category image</h2><p className="mb-4 text-sm text-slate-500">The category must be saved before its image is registered.</p><MediaManager resourceType="category" resourceId={id} assets={current.media ?? []} limit={1} request={m.authorizedRequest} /></Card>}
    </div>
  );
}
