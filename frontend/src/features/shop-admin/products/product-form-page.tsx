import { useNavigate, useParams } from "react-router-dom";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { ProductForm } from "./product-form";
import {
  useCatalogMutations,
  useCategories,
  useProduct,
} from "../catalog/hooks";
export function ProductFormPage() {
  const { id = "" } = useParams();
  const edit = !!id;
  const p = useProduct(id);
  const c = useCategories();
  const m = useCatalogMutations();
  const nav = useNavigate();
  if (edit && p.isLoading) return <Skeleton className="h-96" />;
  if (edit && (p.isError || !p.data))
    return (
      <ErrorState
        title="Product unavailable"
        message={p.error?.message ?? "Product not found"}
        onRetry={() => void p.refetch()}
      />
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title={edit ? "Edit product" : "New product"}
        description={
          edit
            ? "Update supported catalog fields without replacing variants or inventory."
            : "Products begin as drafts."
        }
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Products", href: "/admin/products" },
          { label: edit ? "Edit" : "New" },
        ]}
      />
      <ProductForm
        product={p.data}
        categories={c.data?.items ?? []}
        pending={m.createProduct.isPending || m.updateProduct.isPending}
        onSubmit={async (input) => {
          const saved = edit
            ? await m.updateProduct.mutateAsync({ id, input })
            : await m.createProduct.mutateAsync(input);
          void nav(`/admin/products/${saved._id}`);
        }}
      />
    </div>
  );
}
