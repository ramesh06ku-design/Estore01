import { Router, type Request } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/utils/async-handler.js";
import { authenticate, requireTenantRole } from "./auth/auth.middleware.js";
import {
  categoryListSchema,
  categoryPatchSchema,
  categoryWriteSchema,
} from "./categories/category.validation.js";
import { categoryService } from "./categories/category.service.js";
import { catalogService } from "./products/catalog.service.js";
import {
  inventoryAdjustmentSchema,
  inventoryListSchema,
  productListSchema,
  productPatchSchema,
  productWriteSchema,
  variantPatchSchema,
  variantSchema,
} from "./products/product.validation.js";
import { getEntitlements } from "./plans/entitlement.service.js";
import {
  authorizeMediaSchema,
  completeMediaSchema,
  updateMediaSchema,
} from "./media/media.validation.js";
import { mediaService } from "./media/media.service.js";
import { requireStorefrontOperational } from "./shops/storefront-access.middleware.js";
import { requireGlobalStorefrontOperational } from "./platform-operations/platform-operations.middleware.js";

const audit = (req: Request) => ({
  requestId: req.requestId,
  actor: req.auth,
  shopId: req.tenant!.shopId,
});
export const adminCatalogRouter = Router();
adminCatalogRouter.use(
  authenticate,
  requireTenantRole("shop_owner", "shop_admin"),
);
adminCatalogRouter.post(
  "/categories",
  asyncHandler(async (req, res) => {
    const x = await categoryService.create(
      req.tenant!.shopId,
      categoryWriteSchema.parse(req.body),
      req.auth!,
      audit(req),
    );
    res.status(201).json({ success: true, data: x });
  }),
);
adminCatalogRouter.get(
  "/inventory",
  asyncHandler(async (req, res) =>
    res.json({ success: true, data: await catalogService.inventory(req.tenant!.shopId, inventoryListSchema.parse(req.query)) }),
  ),
);
adminCatalogRouter.get(
  "/categories",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await categoryService.list(
        req.tenant!.shopId,
        categoryListSchema.parse(req.query),
      ),
    }),
  ),
);
adminCatalogRouter.patch(
  "/categories/:id",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await categoryService.update(
        req.tenant!.shopId,
        req.params.id!,
        categoryPatchSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);

adminCatalogRouter.delete(
  "/categories/:id/permanent",
  requireTenantRole("shop_owner"),
  asyncHandler(async (req, res) => {
    const id = z
      .string()
      .regex(/^[a-fA-F0-9]{24}$/)
      .parse(req.params.id);

    const data = await categoryService.deletePermanently(
      req.tenant!.shopId,
      id,
      req.auth!,
      audit(req),
    );

    res.json({
      success: true,
      data,
    });
  }),
);

adminCatalogRouter.delete(
  "/categories/:id",
  asyncHandler(async (req, res) => {
    await categoryService.archive(
      req.tenant!.shopId,
      req.params.id!,
      req.auth!,
      audit(req),
    );
    res.status(204).send();
  }),
);
adminCatalogRouter.patch(
  "/media/:id",
  asyncHandler(async (req, res) =>
    res.json({ success: true, data: await mediaService.update(req.tenant!.shopId, req.params.id!, updateMediaSchema.parse(req.body), req.auth!, audit(req)) }),
  ),
);
adminCatalogRouter.post(
  "/products",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await catalogService.create(
          req.tenant!.shopId,
          productWriteSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
adminCatalogRouter.get(
  "/products",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.list(
        req.tenant!.shopId,
        productListSchema.parse(req.query),
      ),
    }),
  ),
);
adminCatalogRouter.get(
  "/products/:id",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.detail(req.tenant!.shopId, req.params.id!),
    }),
  ),
);
adminCatalogRouter.patch(
  "/products/:id",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.update(
        req.tenant!.shopId,
        req.params.id!,
        productPatchSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
for (const status of ["published", "unpublished", "archived"] as const)
  adminCatalogRouter.post(
    `/products/:id/${status === "published" ? "publish" : status === "unpublished" ? "unpublish" : "archive"}`,
    asyncHandler(async (req, res) =>
      res.json({
        success: true,
        data: await catalogService.transition(
          req.tenant!.shopId,
          req.params.id!,
          status,
          req.auth!,
          audit(req),
        ),
      }),
    ),
  );
adminCatalogRouter.post(
  "/products/:id/variants",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await catalogService.addVariant(
          req.tenant!.shopId,
          req.params.id!,
          variantSchema.parse(req.body),
          req.auth!,
          audit(req),
        ),
      }),
  ),
);
adminCatalogRouter.patch(
  "/products/:productId/variants/:variantId",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.updateVariant(
        req.tenant!.shopId,
        req.params.productId!,
        req.params.variantId!,
        variantPatchSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
adminCatalogRouter.delete(
  "/products/:productId/variants/:variantId",
  asyncHandler(async (req, res) => {
    await catalogService.archiveVariant(
      req.tenant!.shopId,
      req.params.productId!,
      req.params.variantId!,
      req.auth!,
      audit(req),
    );
    res.status(204).send();
  }),
);
adminCatalogRouter.post(
  "/inventory/:itemId/adjust",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.adjustStock(
        req.tenant!.shopId,
        req.params.itemId!,
        inventoryAdjustmentSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
adminCatalogRouter.get(
  "/entitlements",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await getEntitlements(req.tenant!.shopId),
    }),
  ),
);
adminCatalogRouter.post(
  "/media/authorize",
  asyncHandler(async (req, res) =>
    res
      .status(201)
      .json({
        success: true,
        data: await mediaService.authorize(
          req.tenant!.shopId,
          authorizeMediaSchema.parse(req.body),
        ),
      }),
  ),
);
adminCatalogRouter.post(
  "/media/:id/complete",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await mediaService.complete(
        req.tenant!.shopId,
        req.params.id!,
        completeMediaSchema.parse(req.body),
        req.auth!,
        audit(req),
      ),
    }),
  ),
);
adminCatalogRouter.delete(
  "/media/:id",
  asyncHandler(async (req, res) => {
    await mediaService.remove(
      req.tenant!.shopId,
      req.params.id!,
      req.auth!,
      audit(req),
    );
    res.status(204).send();
  }),
);

export const storefrontRouter = Router();
storefrontRouter.use(requireGlobalStorefrontOperational);
storefrontRouter.use(requireStorefrontOperational);
storefrontRouter.get(
  "/categories",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await categoryService.list(
        req.tenant!.shopId,
        categoryListSchema.parse(req.query),
        true,
      ),
    }),
  ),
);
storefrontRouter.get(
  "/products",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.list(
        req.tenant!.shopId,
        productListSchema.parse(req.query),
        true,
      ),
    }),
  ),
);
storefrontRouter.get(
  "/products/:slug",
  asyncHandler(async (req, res) =>
    res.json({
      success: true,
      data: await catalogService.publicBySlug(
        req.tenant!.shopId,
        req.params.slug!,
      ),
    }),
  ),
);
