import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/services/api/client";
import { paiseToInr } from "../catalog/money";
import { useUnsavedChanges } from "../shared/use-unsaved-changes";
import { toProductInput } from "./product-mapper";
import {
  productFormSchema,
  type ProductFormValues,
} from "../catalog/validation";
import type { Category, Product, ProductInput } from "../catalog/types";
const blank: ProductFormValues = {
  name: "",
  slug: "",
  description: "",
  shortDescription: "",
  brand: "",
  productType: "simple",
  priceInr: "0.00",
  compareAtInr: "",
  sku: "",
  categoryId: "",
  tags: "",
  optionName: "",
  optionValues: "",
};
function values(p?: Product): ProductFormValues {
  const o = p?.options[0];
  return p
    ? {
        name: p.name,
        slug: p.slug,
        description: p.description ?? "",
        shortDescription: p.shortDescription ?? "",
        brand: p.brand ?? "",
        productType: p.productType,
        priceInr: paiseToInr(p.basePricePaise),
        compareAtInr:
          p.compareAtPricePaise === undefined
            ? ""
            : paiseToInr(p.compareAtPricePaise),
        sku: p.sku ?? "",
        categoryId: p.categoryIds[0] ?? "",
        tags: p.tags.join(", "),
        optionName: o?.name ?? "",
        optionValues: o?.values.join(", ") ?? "",
      }
    : blank;
}
export function ProductForm({
  product,
  categories,
  onSubmit,
  pending,
}: {
  product?: Product;
  categories: Category[];
  onSubmit: (x: ProductInput) => Promise<void>;
  pending: boolean;
}) {
  const f = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: values(product),
  });
  useEffect(() => f.reset(values(product)), [f, product]);
  useUnsavedChanges(f.formState.isDirty);
  const submit = f.handleSubmit(async (v) => {
    try {
      await onSubmit(toProductInput(v));
      f.reset(v);
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [k, m] of Object.entries(e.fieldMessages()))
          f.setError(k as keyof ProductFormValues, { message: m });
        f.setError("root", { message: e.message });
      } else f.setError("root", { message: "Unable to save product" });
    }
  });
  const type = useWatch({ control: f.control, name: "productType" });
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      {f.formState.errors.root?.message && (
        <Alert variant="error">{f.formState.errors.root.message}</Alert>
      )}
      <Card className="grid gap-5 p-5 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <h2 className="font-bold">Basic information</h2>
        </div>
        {(["name", "slug", "brand"] as const).map((k) => (
          <FormField
            key={k}
            id={k}
            label={
              k === "name" ? "Product name" : k[0]!.toUpperCase() + k.slice(1)
            }
            error={f.formState.errors[k]?.message}
          >
            <Input
              id={k}
              {...f.register(k)}
              aria-invalid={!!f.formState.errors[k]}
            />
          </FormField>
        ))}
        <FormField id="categoryId" label="Category">
          <select
            id="categoryId"
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            {...f.register("categoryId")}
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option value={c._id} key={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <div className="lg:col-span-2">
          <FormField
            id="shortDescription"
            label="Short description"
            error={f.formState.errors.shortDescription?.message}
          >
            <textarea
              id="shortDescription"
              className="min-h-20 w-full rounded-lg border border-slate-300 p-3"
              {...f.register("shortDescription")}
            />
          </FormField>
        </div>
        <div className="lg:col-span-2">
          <FormField
            id="description"
            label="Description"
            error={f.formState.errors.description?.message}
          >
            <textarea
              id="description"
              className="min-h-36 w-full rounded-lg border border-slate-300 p-3"
              {...f.register("description")}
            />
          </FormField>
        </div>
        <FormField id="tags" label="Tags" hint="Comma separated">
          <Input id="tags" {...f.register("tags")} />
        </FormField>
      </Card>
      <Card className="grid gap-5 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="font-bold">Pricing and identification</h2>
          <p className="text-sm text-slate-500">
            INR is converted exactly to integer paise before submission.
          </p>
        </div>
        <FormField
          id="priceInr"
          label="Selling price (₹)"
          error={f.formState.errors.priceInr?.message}
        >
          <Input
            id="priceInr"
            inputMode="decimal"
            {...f.register("priceInr")}
          />
        </FormField>
        <FormField
          id="compareAtInr"
          label="Compare-at price (₹)"
          error={f.formState.errors.compareAtInr?.message}
        >
          <Input
            id="compareAtInr"
            inputMode="decimal"
            {...f.register("compareAtInr")}
          />
        </FormField>
        <FormField id="sku" label="SKU" error={f.formState.errors.sku?.message}>
          <Input id="sku" {...f.register("sku")} />
        </FormField>
        <FormField id="productType" label="Product type">
          <select
            id="productType"
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
            {...f.register("productType")}
          >
            <option value="simple">Simple</option>
            <option value="variable">Variable</option>
          </select>
        </FormField>
        {type === "variable" && (
          <>
            <FormField
              id="optionName"
              label="Option name"
              error={f.formState.errors.optionName?.message}
            >
              <Input
                id="optionName"
                placeholder="Size"
                {...f.register("optionName")}
              />
            </FormField>
            <FormField
              id="optionValues"
              label="Option values"
              error={f.formState.errors.optionValues?.message}
              hint="Comma separated; variants are created after saving"
            >
              <Input
                id="optionValues"
                placeholder="Small, Medium, Large"
                {...f.register("optionValues")}
              />
            </FormField>
          </>
        )}
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {product ? "Save changes" : "Create draft product"}
        </Button>
      </div>
    </form>
  );
}
