import { AppError } from "../../common/errors/app-error.js";
import { recordAuditEvent, type AuditContext } from "../audit/audit.service.js";
import type { AuthPrincipal } from "../auth/auth.types.js";
import { ProductModel } from "../products/product.model.js";
import { MediaAssetModel } from "../media/media.model.js";
import { CategoryModel } from "./category.model.js";

async function validateParent(
  shopId: string,
  categoryId: string | undefined,
  parentId: string | null | undefined,
) {
  if (!parentId) return;
  if (parentId === categoryId)
    throw new AppError(409, "Category hierarchy cycle", "CATEGORY_CYCLE");
  let current: string | undefined = parentId;
  for (let depth = 0; depth < 50 && current; depth++) {
    const parent = await CategoryModel.findOne({
      _id: current,
      shopId,
      status: "active",
    })
      .select("parentId")
      .lean()
      .exec();
    if (!parent)
      throw new AppError(
        400,
        "Parent category is not in this shop",
        "INVALID_CATEGORY_PARENT",
      );
    if (String(parent._id) === categoryId)
      throw new AppError(409, "Category hierarchy cycle", "CATEGORY_CYCLE");
    current = parent.parentId ? String(parent.parentId) : undefined;
  }
  if (current)
    throw new AppError(
      409,
      "Category hierarchy is too deep",
      "CATEGORY_DEPTH_EXCEEDED",
    );
}

export const categoryService = {
  async create(
    shopId: string,
    input: Record<string, unknown>,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    await validateParent(
      shopId,
      undefined,
      input.parentId as string | undefined,
    );
    const category = await CategoryModel.create({ ...input, shopId });
    await recordAuditEvent({
      ...audit,
      actor,
      shopId,
      action: "category.created",
      targetType: "category",
      targetId: category.id,
    });
    return category;
  },
  async update(
    shopId: string,
    id: string,
    input: Record<string, unknown>,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    await validateParent(
      shopId,
      id,
      input.parentId as string | null | undefined,
    );
    const category = await CategoryModel.findOneAndUpdate(
      { _id: id, shopId, status: "active" },
      { $set: input },
      { new: true, runValidators: true },
    ).exec();
    if (!category)
      throw new AppError(404, "Category not found", "CATEGORY_NOT_FOUND");
    await recordAuditEvent({
      ...audit,
      actor,
      shopId,
      action: "category.updated",
      targetType: "category",
      targetId: id,
    });
    return category;
  },
  async archive(
    shopId: string,
    id: string,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    if (
      await ProductModel.exists({
        shopId,
        categoryIds: id,
        status: { $ne: "archived" },
      })
    )
      throw new AppError(
        409,
        "Category is referenced by products",
        "CATEGORY_IN_USE",
      );
    if (await CategoryModel.exists({ shopId, parentId: id, status: "active" }))
      throw new AppError(
        409,
        "Archive child categories first",
        "CATEGORY_HAS_CHILDREN",
      );
    const category = await CategoryModel.findOneAndUpdate(
      { _id: id, shopId },
      { $set: { status: "archived" } },
      { new: true },
    ).exec();
    if (!category)
      throw new AppError(404, "Category not found", "CATEGORY_NOT_FOUND");
    await recordAuditEvent({
      ...audit,
      actor,
      shopId,
      action: "category.archived",
      targetType: "category",
      targetId: id,
    });
  },
  async list(
    shopId: string,
    input: {
      limit: number;
      cursor?: string | undefined;
      status?: string | undefined;
    },
    publicOnly = false,
  ) {
    const filter = {
      shopId,
      ...(publicOnly
        ? { status: "active" }
        : input.status
          ? { status: input.status }
          : {}),
      ...(input.cursor ? { _id: { $gt: input.cursor } } : {}),
    };
    const items = await CategoryModel.find(filter)
      .sort({ sortOrder: 1, _id: 1 })
      .limit(input.limit)
      .lean()
      .exec();
    const media = await MediaAssetModel.find({ shopId, resourceType: "category", resourceId: { $in: items.map((item) => item._id) }, status: "ready" }).select("resourceId deliveryUrl mimeType bytes position primary status").sort({ primary: -1, position: 1 }).lean();
    return {
      items: items.map((item) => ({ ...item, media: media.filter((asset) => String(asset.resourceId) === String(item._id)) })),
      nextCursor:
        items.length === input.limit ? String(items.at(-1)!._id) : null,
    };
  },
};
