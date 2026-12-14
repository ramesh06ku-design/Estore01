import { AppError } from "../../common/errors/app-error.js";
import { recordAuditEvent, type AuditContext } from "../audit/audit.service.js";
import type { AuthPrincipal } from "../auth/auth.types.js";
import { ProductModel } from "../products/product.model.js";
import { MediaAssetModel } from "../media/media.model.js";
import { CategoryModel } from "./category.model.js";
import mongoose from "mongoose";
import { queueResourceMediaCleanup } from "../media/cleanup.service.js";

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
  async deletePermanently(
  shopId: string,
  id: string,
  actor: AuthPrincipal,
  audit: AuditContext,
) {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const category = await CategoryModel.findOne({
        _id: id,
        shopId,
      }).session(session);

      if (!category) {
        throw new AppError(
          404,
          "Category not found",
          "CATEGORY_NOT_FOUND"
        );
      }

      if (category.status !== "archived") {
        throw new AppError(
          409,
          "Archive the category before deleting it",
          "CATEGORY_ARCHIVE_REQUIRED"
        );
      }

      const product = await ProductModel.exists({
        shopId,
        categoryIds: id,
      }).session(session);

      if (product) {
        throw new AppError(
          409,
          "Category is referenced by products",
          "CATEGORY_IN_USE"
        );
      }

      const child = await CategoryModel.exists({
        shopId,
        parentId: id,
      }).session(session);

      if (child) {
        throw new AppError(
          409,
          "Delete child categories first",
          "CATEGORY_HAS_CHILDREN"
        );
      }

      const queuedImages = await queueResourceMediaCleanup(
        shopId,
        "category",
        id,
        session
      );

      await CategoryModel.deleteOne({
        _id: id,
        shopId,
        status: "archived",
      }).session(session);

      await recordAuditEvent({
        ...audit,
        actor,
        shopId,
        action: "category.permanently_deleted",
        targetType: "category",
        targetId: id,
        metadata: { queuedImages },
      }, session);
    });

    return {
      message: "Category deleted. Image cleanup queued.",
    };
  } finally {
    await session.endSession();
  }
},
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
