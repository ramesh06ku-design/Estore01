import { z } from "zod";
const oid = z.string().regex(/^[a-f\d]{24}$/i);
export const authorizeMediaSchema = z
  .object({
    resourceType: z.enum([
  "product",
  "category",
  "shop_logo",
  "shop_banner",
]),
    resourceId: oid,
    position: z.number().int().min(0).max(1000).default(0),
    primary: z.boolean().default(false),
  })
  .strict();
export const completeMediaSchema = z
  .object({
    uploadToken: z.string().min(32).max(512),
    contentBase64: z.string().max(14_000_000).optional(),
    mimeType: z
      .enum(["image/jpeg", "image/png", "image/gif", "image/webp"])
      .optional(),
  })
  .strict();
export const updateMediaSchema = z.object({ position: z.number().int().min(0).max(1000).optional(), primary: z.boolean().optional() }).strict().refine((value) => Object.keys(value).length > 0);
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
