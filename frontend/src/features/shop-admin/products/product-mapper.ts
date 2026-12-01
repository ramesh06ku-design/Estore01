import { inrToPaise } from "../catalog/money";
import type { ProductFormValues } from "../catalog/validation";
import type { ProductInput } from "../catalog/types";
export function toProductInput(v: ProductFormValues): ProductInput {
  return {
    name: v.name.trim(),
    slug: v.slug.trim(),
    description: v.description.trim() || undefined,
    shortDescription: v.shortDescription.trim() || undefined,
    brand: v.brand.trim() || undefined,
    productType: v.productType,
    basePricePaise: inrToPaise(v.priceInr),
    compareAtPricePaise: v.compareAtInr
      ? inrToPaise(v.compareAtInr)
      : undefined,
    sku: v.sku.trim() || undefined,
    categoryIds: v.categoryId ? [v.categoryId] : [],
    tags: v.tags
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    options:
      v.productType === "variable"
        ? [
            {
              name: v.optionName.trim(),
              values: v.optionValues
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            },
          ]
        : [],
  };
}
