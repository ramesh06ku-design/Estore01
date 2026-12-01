import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert } from "@/components/feedback/alert";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { PageHeader } from "@/components/navigation/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatPaise, inrToPaise } from "../catalog/money";
import { MediaManager } from "../media/media-manager";
import { VariantEditor } from "./variant-editor";
import {
  useCatalogMutations,
  useEntitlements,
  useProduct,
} from "../catalog/hooks";
export function ProductDetailPage() {
  const { id = "" } = useParams();
  const q = useProduct(id);
  const ent = useEntitlements();
  const m = useCatalogMutations();
  const [notice, setNotice] = useState("");
  const [variant, setVariant] = useState({ sku: "", price: "", values: "" });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError || !q.data)
    return (
      <ErrorState
        title="Product unavailable"
        message={q.error?.message ?? "Product not found"}
        onRetry={() => void q.refetch()}
      />
    );
  const p = q.data;
  const inv = Array.isArray(p.inventory) ? p.inventory : [];
  async function act(action: "publish" | "unpublish" | "archive") {
    if (!confirm(`${action} ${p.name}?`)) return;
    try {
      await m.transition.mutateAsync({ id, action });
      setNotice(`Product ${action} succeeded.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Action failed");
    }
  }
  async function addVariant(e: React.FormEvent) {
    e.preventDefault();
    try {
      const entries = variant.values
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const optionValues = Object.fromEntries(
        p.options[0]?.name && entries[0]
          ? [[p.options[0].name, entries[0]]]
          : [],
      );
      await m.addVariant.mutateAsync({
        id,
        input: {
          sku: variant.sku,
          pricePaise: inrToPaise(variant.price),
          optionValues,
          initialStock: 0,
          lowStockThreshold: 0,
        },
      });
      setVariant({ sku: "", price: "", values: "" });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Unable to add variant");
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={p.name}
        description={`/${p.slug}`}
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Products", href: "/admin/products" },
          { label: p.name },
        ]}
        action={
          <Link to={`/admin/products/${id}/edit`}>
            <Button variant="secondary">Edit product</Button>
          </Link>
        }
      />
      {notice && (
        <Alert variant={notice.includes("succeeded") ? "success" : "error"}>
          {notice}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge>{p.status}</Badge>
        {p.status !== "published" && p.status !== "archived" && (
          <Button
            onClick={() => void act("publish")}
            loading={m.transition.isPending}
          >
            Publish
          </Button>
        )}
        {p.status === "published" && (
          <Button variant="secondary" onClick={() => void act("unpublish")}>
            Unpublish
          </Button>
        )}
        {p.status !== "archived" && (
          <Button variant="danger" onClick={() => void act("archive")}>
            Archive
          </Button>
        )}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="font-bold">Catalog details</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Price</dt>
              <dd className="font-semibold">{formatPaise(p.basePricePaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">SKU</dt>
              <dd>{p.sku ?? "Variant-managed"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Type</dt>
              <dd className="capitalize">{p.productType}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Updated</dt>
              <dd>{new Date(p.updatedAt).toLocaleString("en-IN")}</dd>
            </div>
          </dl>
          <p className="mt-5 whitespace-pre-wrap text-sm text-slate-700">
            {p.description || "No description."}
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="font-bold">Publication allowance</h2>
          <p className="mt-3 text-sm text-slate-600">
            {ent.data
              ? `${ent.data.limits.publishedProducts} published products on ${ent.data.name}.`
              : "Loading plan limits…"}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            The server atomically enforces quota during publication.
          </p>
        </Card>
      </div>
      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <h2 className="font-bold">Read-only inventory</h2>
          <p className="text-sm text-slate-500">
            Adjustments are reserved for Milestone 3.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "Item",
                  "On hand",
                  "Reserved",
                  "Available",
                  "Damaged",
                  "Non-resellable",
                ].map((x) => (
                  <th className="px-4 py-3 text-left" key={x}>
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inv.map((i) => (
                <tr className="border-t" key={i._id}>
                  <td className="px-4 py-3">
                    {i.variantId ?? "Simple product"}
                  </td>
                  <td className="px-4">{i.stockOnHand}</td>
                  <td className="px-4">{i.reservedStock}</td>
                  <td className="px-4">{i.availableStock}</td>
                  <td className="px-4">{i.damagedStock}</td>
                  <td className="px-4">{i.nonResellableStock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {p.productType === "variable" && (
        <Card className="p-5">
          <h2 className="font-bold">Variants</h2>
          <div className="mt-4 space-y-2">
            {p.variants?.map((v) => <VariantEditor key={v._id} variant={v} options={p.options} onSave={async(input)=>{await m.updateVariant.mutateAsync({pid:id,id:v._id,input})}} onArchive={async()=>{await m.archiveVariant.mutateAsync({pid:id,id:v._id})}} />)}
          </div>
          <form
            className="mt-5 grid gap-3 sm:grid-cols-4"
            onSubmit={(event) => void addVariant(event)}
          >
            <Input
              required
              placeholder="SKU"
              value={variant.sku}
              onChange={(e) =>
                setVariant((x) => ({ ...x, sku: e.target.value }))
              }
            />
            <Input
              required
              placeholder="Price ₹"
              value={variant.price}
              onChange={(e) =>
                setVariant((x) => ({ ...x, price: e.target.value }))
              }
            />
            <Input
              required
              placeholder={p.options[0]?.values.join(", ") || "Option value"}
              value={variant.values}
              onChange={(e) =>
                setVariant((x) => ({ ...x, values: e.target.value }))
              }
            />
            <Button type="submit">Add variant</Button>
          </form>
        </Card>
      )}
      <Card className="p-5">
        <h2 className="font-bold">Media</h2>
        <p className="mt-1 text-sm text-slate-500">
          Live Cloudinary remains disabled. Existing ready assets can be safely
          removed; development uploads use the configured provider.
        </p>
        <div className="mt-4"><MediaManager resourceType="product" resourceId={id} assets={p.media??[]} limit={ent.data?.limits.imagesPerProduct??0} request={m.authorizedRequest}/></div>
      </Card>
    </div>
  );
}
