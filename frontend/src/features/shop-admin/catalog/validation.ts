import { z } from "zod";
import { inrToPaise } from "./money";
export const productFormSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase letters, numbers and hyphens",
      ),
    description: z.string().max(20000),
    shortDescription: z.string().max(500),
    brand: z.string().max(120),
    productType: z.enum(["simple", "variable"]),
    priceInr: z.string().refine(
      (v) => {
        try {
          inrToPaise(v);
          return true;
        } catch {
          return false;
        }
      },
      { message: "Enter a valid INR amount" },
    ),
    compareAtInr: z.string(),
    sku: z.string().max(80),
    categoryId: z.string(),
    tags: z.string(),
    optionName: z.string().max(50),
    optionValues: z.string(),
  })
  .superRefine((v, c) => {
    if (v.compareAtInr) {
      try {
        if (inrToPaise(v.compareAtInr) < inrToPaise(v.priceInr))
          c.addIssue({
            code: "custom",
            path: ["compareAtInr"],
            message: "Compare-at price cannot be below selling price",
          });
      } catch {
        c.addIssue({
          code: "custom",
          path: ["compareAtInr"],
          message: "Enter a valid INR amount",
        });
      }
    }
    if (
      v.productType === "variable" &&
      (!v.optionName.trim() || !v.optionValues.split(",").some((x) => x.trim()))
    )
      c.addIssue({
        code: "custom",
        path: ["optionValues"],
        message: "Variable products require an option and values",
      });
  });
export type ProductFormValues = z.infer<typeof productFormSchema>;
export const categoryFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(2000),
  parentId: z.string(),
  sortOrder: z.number().int().min(-10000).max(10000),
});
export type CategoryFormValues = z.infer<typeof categoryFormSchema>;
