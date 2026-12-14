/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import {
  generateOpaqueToken,
  hashOpaqueToken,
} from "../../common/security/opaque-token.js";
import {
  imageProvider,
  newProviderId,
} from "../../integrations/media/image.provider.js";
import { CategoryModel } from "../categories/category.model.js";
import { ProductModel } from "../products/product.model.js";
import { ShopModel } from "../shops/shop.model.js";
import { getEntitlements } from "../plans/entitlement.service.js";
import { recordAuditEvent, type AuditContext } from "../audit/audit.service.js";
import type { AuthPrincipal } from "../auth/auth.types.js";
import { MediaAssetModel } from "./media.model.js";
import { MediaCleanupModel, MediaQuotaModel } from "./media-cleanup.model.js";
import type { UpdateMediaInput } from "./media.validation.js";
async function resourceExists(
  shopId: string,
  t: "product" | "category" | "shop_logo" | "shop_banner",
  id: string,
) {
  switch (t) {
    case "product":
      return ProductModel.exists({
        _id: id,
        shopId,
        status: { $ne: "archived" },
      });

    case "category":
      return CategoryModel.exists({
        _id: id,
        shopId,
        status: "active",
      });

    case "shop_logo":
    case "shop_banner":
      if (id !== shopId) return false;

      return ShopModel.exists({
        _id: shopId,
        status: "active",
      });

    default:
      return false;
  }
}
export const mediaService = {
  async authorize(shopId: string, input: any) {
    if (!(await resourceExists(shopId, input.resourceType, input.resourceId)))
      throw new AppError(
        404,
        "Media resource not found",
        "MEDIA_RESOURCE_NOT_FOUND",
      );
    const raw = generateOpaqueToken(),
      providerPublicId = newProviderId(shopId);
    const asset = await MediaAssetModel.create({
      ...input,
      shopId,
      provider:
        process.env.MEDIA_PROVIDER === "cloudinary"
          ? "cloudinary"
          : "development",
      providerPublicId,
      uploadTokenHash: hashOpaqueToken(raw),
    });
    return {
      mediaId: asset.id,
      uploadToken: raw,
      provider: await imageProvider.authorize(providerPublicId),
    };
  },
  async complete(
    shopId: string,
    id: string,
    input: any,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    const asset = await MediaAssetModel.findOne({
      _id: id,
      shopId,
      status: "pending",
    }).select("+uploadTokenHash");
    if (!asset || asset.uploadTokenHash !== hashOpaqueToken(input.uploadToken))
      throw new AppError(
        400,
        "Invalid media completion",
        "INVALID_MEDIA_TOKEN",
      );

      if (
  !(await resourceExists(
    shopId,
    asset.resourceType as
      | "product"
      | "category"
      | "shop_logo"
      | "shop_banner",
    String(asset.resourceId)
  ))
) {
  throw new AppError(
    409,
    "Media resource is no longer available",
    "MEDIA_RESOURCE_UNAVAILABLE"
  );
}

const uploadActivity =
  await MediaAssetModel.updateOne(
    {
      _id: asset._id,
      shopId,
      status: "pending",
      uploadTokenHash:
        hashOpaqueToken(input.uploadToken),
    },
    {
      $set: {
        updatedAt: new Date(),
      },
    },
  );

if (uploadActivity.matchedCount !== 1) {
  throw new AppError(
    409,
    "Media upload is no longer available",
    "MEDIA_UPLOAD_CANCELLED"
  );
}
    const info = await imageProvider.inspect(
  asset.providerPublicId,
  input.contentBase64
    ? Buffer.from(input.contentBase64, "base64")
    : undefined,
  input.mimeType,
).catch(async (error: unknown) => {
  await MediaCleanupModel.updateOne(
    {
      shopId,
      mediaId: asset._id,
      status: {
        $in: ["pending", "processing", "failed"],
      },
    },
    {
      $setOnInsert: {
        shopId,
        mediaId: asset._id,
        providerPublicId: asset.providerPublicId,
        status: "pending",
        attempts: 0,
        nextAttemptAt: new Date(
          Date.now() + 15 * 60_000
        ),
      },
    },
    { upsert: true },
  );

  throw error;
});
    const plan = await getEntitlements(shopId);
    const isBranding =
  asset.resourceType === "shop_logo" ||
  asset.resourceType === "shop_banner";

const limit =
  asset.resourceType === "product"
    ? plan.limits!.imagesPerProduct
    : isBranding
      ? 2
      : 1;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const pendingAsset = await MediaAssetModel.findOne({
  _id: asset._id,
  shopId,
  status: "pending",
  uploadTokenHash: hashOpaqueToken(input.uploadToken),
}).session(session);

if (!pendingAsset) {
  throw new AppError(
    409,
    "Media upload is no longer available",
    "MEDIA_UPLOAD_CANCELLED"
  );
}
        await MediaQuotaModel.updateOne(
          {
            shopId,
            resourceType: asset.resourceType,
            resourceId: asset.resourceId,
          },
          { $setOnInsert: { readyImages: 0 } },
          { upsert: true, session },
        );
        const q = await MediaQuotaModel.findOneAndUpdate(
          {
            shopId,
            resourceType: asset.resourceType,
            resourceId: asset.resourceId,
            readyImages: { $lt: limit },
          },
          { $inc: { readyImages: 1 } },
          { new: true, session },
        );
        if (!q)
          throw new AppError(
            409,
            "Image allowance reached",
            "IMAGE_QUOTA_EXCEEDED",
          );
        const completedAsset = await MediaAssetModel.findOneAndUpdate(
  {
    _id: asset._id,
    shopId,
    status: "pending",
    uploadTokenHash: hashOpaqueToken(input.uploadToken),
  },
  {
    $set: {
      ...info,
      status: "ready",
    },
    $unset: {
      uploadTokenHash: 1,
    },
  },
  {
    new: true,
    runValidators: true,
    session,
  },
);

if (!completedAsset) {
  throw new AppError(
    409,
    "Media upload was cancelled",
    "MEDIA_UPLOAD_CANCELLED"
  );
}

Object.assign(asset, info, {
  status: "ready",
  uploadTokenHash: undefined,
});
        if (asset.primary)
          await MediaAssetModel.updateMany(
            {
              _id: { $ne: asset._id },
              shopId,
              resourceType: asset.resourceType,
              resourceId: asset.resourceId,
            },
            { $set: { primary: false } },
            { session },
          );
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId,
            action: "media.attached",
            targetType: "media_asset",
            targetId: asset.id,
          },
          session,
        );
      });
      return asset;
    } catch (e) {
      await MediaCleanupModel.updateOne(
        { mediaId: asset._id, status: { $in: ["pending", "failed"] } },
        {
          $setOnInsert: { shopId, providerPublicId: asset.providerPublicId },
          $set: { status: "pending", nextAttemptAt: new Date() },
        },
        { upsert: true },
      );
      throw e;
    } finally {
      await session.endSession();
    }
  },
  async remove(
    shopId: string,
    id: string,
    actor: AuthPrincipal,
    audit: AuditContext,
  ) {
    if (
      await ShopModel.exists({
        _id: shopId,
        $or: [{ logoMediaId: id }, { bannerMediaId: id }],
      })
    )
      throw new AppError(
        409,
        "Media is referenced by shop settings",
        "MEDIA_IN_USE",
      );
    const session = await mongoose.startSession();
    let asset: any;
    try {
      await session.withTransaction(async () => {
        asset = await MediaAssetModel.findOneAndUpdate(
          { _id: id, shopId, status: "ready" },
          { $set: { status: "deleting" } },
          { new: true, session },
        );
        if (!asset)
          throw new AppError(404, "Media not found", "MEDIA_NOT_FOUND");
        await MediaQuotaModel.updateOne(
          {
            shopId,
            resourceType: asset.resourceType,
            resourceId: asset.resourceId,
            readyImages: { $gt: 0 },
          },
          { $inc: { readyImages: -1 } },
          { session },
        );
        await recordAuditEvent(
          {
            ...audit,
            actor,
            shopId,
            action: "media.deleted",
            targetType: "media_asset",
            targetId: id,
          },
          session,
        );
      });
      try {
        await imageProvider.remove(asset.providerPublicId);
        await MediaAssetModel.updateOne(
          { _id: id },
          { $set: { status: "deleted" } },
        );
      } catch {
        await MediaAssetModel.updateOne(
          { _id: id },
          { $set: { status: "cleanup_pending" } },
        );
        await MediaCleanupModel.create({
          shopId,
          mediaId: id,
          providerPublicId: asset.providerPublicId,
        });
      }
    } finally {
      await session.endSession();
    }
  },
  async update(shopId: string, id: string, input: UpdateMediaInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let result: InstanceType<typeof MediaAssetModel> | null = null;
      await session.withTransaction(async () => {
        const asset = await MediaAssetModel.findOne({ _id: id, shopId, status: "ready" }).session(session);
        if (!asset) throw new AppError(404, "Media not found", "MEDIA_NOT_FOUND");
        if (input.primary === true) await MediaAssetModel.updateMany({ _id: { $ne: id }, shopId, resourceType: asset.resourceType, resourceId: asset.resourceId, status: "ready" }, { $set: { primary: false } }, { session });
        if (input.position !== undefined) {
          const siblings = await MediaAssetModel.find({ shopId, resourceType: asset.resourceType, resourceId: asset.resourceId, status: "ready" }).sort({ position: 1, _id: 1 }).session(session);
          const reordered = siblings.filter((item) => item.id !== id);
          reordered.splice(Math.min(input.position, reordered.length), 0, asset);
          await MediaAssetModel.bulkWrite(reordered.map((item, position) => ({ updateOne: { filter: { _id: item._id, shopId }, update: { $set: { position } } } })), { session });
          input.position = reordered.findIndex((item) => item.id === id);
        }
        asset.set(input);
        await asset.save({ session });
        const metadata = Object.fromEntries(Object.entries(input).filter((entry): entry is [string, number | boolean] => entry[1] !== undefined));
        await recordAuditEvent({ ...audit, actor, shopId, action: "media.updated", targetType: "media_asset", targetId: id, metadata }, session);
        result = asset;
      });
      return result;
    } finally { await session.endSession(); }
  },
};
