import { useState } from "react";
import { Link } from "react-router-dom";
import { Package, Plus, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCategories, useEntitlements, useProducts } from "../catalog/hooks";
import { formatPaise } from "../catalog/money";

export function ProductDirectoryPage() {
  const [draft, setDraft] = useState({
    search: "",
    status: "",
    productType: "",
    categoryId: "",
    available: "",
  });
  const [filters, setFilters] = useState<Record<string, unknown>>({
    limit: 20,
    sort: "newest",
  });
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const [page, setPage] = useState(0);
  const products = useProducts({ ...filters, cursor: cursors[page] });
  const categories = useCategories();
  const entitlements = useEntitlements();
  function apply(event: React.FormEvent) {
    event.preventDefault();
    const next: Record<string, unknown> = { limit: 20, sort: "newest" };
    if (draft.search.trim().length >= 2) next.search = draft.search.trim();
    if (draft.status) next.status = draft.status;
    if (draft.productType) next.productType = draft.productType;
    if (draft.categoryId) next.categoryId = draft.categoryId;
    if (draft.available) next.available = draft.available === "yes";
    setPage(0);
    setCursors([undefined]);
    setFilters(next);
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        description="Manage tenant-scoped catalog, prices, variants and publication."
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Products" },
        ]}
        action={
          <Link to="/admin/products/new">
            <Button>
              <Plus className="size-4" />
              New product
            </Button>
          </Link>
        }
      />
      {entitlements.data && (
        <Card className="p-4 text-sm">
          <strong>{entitlements.data.name} plan</strong>
          <span className="ml-2 text-slate-500">
            Up to {entitlements.data.limits.publishedProducts} published
            products, {entitlements.data.limits.variantsPerProduct} variants and{" "}
            {entitlements.data.limits.imagesPerProduct} images per product.
          </span>
        </Card>
      )}
      <Card className="p-4">
        <form
          onSubmit={apply}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-6"
        >
          <Input
            aria-label="Search products"
            placeholder="Search products"
            value={draft.search}
            onChange={(e) =>
              setDraft((v) => ({ ...v, search: e.target.value }))
            }
          />
          {(
            [
              [
                "status",
                "All statuses",
                ["draft", "published", "unpublished", "archived"],
              ],
              ["productType", "All types", ["simple", "variable"]],
              ["available", "All stock", ["yes", "no"]],
            ] as const
          ).map(([key, label, options]) => (
            <select
              key={key}
              aria-label={label}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
              value={draft[key]}
              onChange={(e) =>
                setDraft((v) => ({ ...v, [key]: e.target.value }))
              }
            >
              <option value="">{label}</option>
              {options.map((option) => (
                <option value={option} key={option}>
                  {option}
                </option>
              ))}
            </select>
          ))}
          <select
            aria-label="Category"
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
            value={draft.categoryId}
            onChange={(e) =>
              setDraft((v) => ({ ...v, categoryId: e.target.value }))
            }
          >
            <option value="">All categories</option>
            {categories.data?.items.map((category) => (
              <option value={category._id} key={category._id}>
                {category.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Button type="submit">Apply</Button>
            <Button
              type="button"
              variant="ghost"
              aria-label="Refresh products"
              onClick={() => void products.refetch()}
            >
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </form>
      </Card>
      {products.isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </Card>
      ) : products.isError ? (
        <ErrorState
          title="Products unavailable"
          message={products.error.message}
          onRetry={() => void products.refetch()}
        />
      ) : !products.data?.items.length ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Create a draft product or adjust the filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[70rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  {[
                    "Product",
                    "SKU / variants",
                    "Type",
                    "Price",
                    "Available",
                    "Status",
                    "Updated",
                  ].map((label) => (
                    <th className="px-4 py-3" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {products.data.items.map((product) => (
                  <tr key={product._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        className="font-semibold text-brand-700"
                        to={`/admin/products/${product._id}`}
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs text-slate-500">/{product.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      {product.sku ?? product.variantSkus?.join(", ") ?? "—"}
                      <p className="text-xs text-slate-500">
                        {product.variantCount ?? 0} variants
                      </p>
                    </td>
                    <td className="px-4 py-3 capitalize">
                      {product.productType}
                    </td>
                    <td className="px-4 py-3">
                      {product.priceRangePaise
                        ? `${formatPaise(product.priceRangePaise.min)}–${formatPaise(product.priceRangePaise.max)}`
                        : formatPaise(product.basePricePaise)}
                    </td>
                    <td className="px-4 py-3">
                      {!Array.isArray(product.inventory)
                        ? (product.inventory?.available ?? 0)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{product.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(product.updatedAt).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between border-t p-4">
            <Button
              variant="secondary"
              disabled={!page}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-500">Page {page + 1}</span>
            <Button
              variant="secondary"
              disabled={!products.data.nextCursor}
              onClick={() => {
                const cursor = products.data?.nextCursor;
                if (cursor) {
                  setCursors((value) => [...value, cursor]);
                  setPage((value) => value + 1);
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
