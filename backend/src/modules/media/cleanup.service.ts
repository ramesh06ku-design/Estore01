import { ShopModel } from '../shops/shop.model.js';
import { AppError } from '../../common/errors/app-error.js';
import type { ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import type{ImageProvider}from'../../integrations/media/image.provider.js';
import{imageProvider}from'../../integrations/media/image.provider.js';import{MediaAssetModel}from'./media.model.js';
import {
  MediaCleanupModel,
  MediaQuotaModel,
} from './media-cleanup.model.js';
export async function processMediaCleanupBatch(
  provider: ImageProvider = imageProvider,
  limit = 100
) {
  let processed = 0;

  for (; processed < limit; processed++) {
    const now = new Date();

    const task = await MediaCleanupModel.findOneAndUpdate(
      {
        $or: [
          {
            status: { $in: ['pending', 'failed'] },
            nextAttemptAt: { $lte: now },
          },
          {
            status: 'processing',
            claimedUntil: { $lte: now },
          },
        ],
      },
      {
        $set: {
          status: 'processing',
          claimedUntil: new Date(
            now.getTime() + 5 * 60_000
          ),
        },
        $inc: { attempts: 1 },
      },
      {
        new: true,
        sort: { nextAttemptAt: 1 },
      }
    );

    if (!task) break;

    try {
      const asset = await MediaAssetModel.findOne({
        _id: task.mediaId,
        shopId: task.shopId,
        providerPublicId: task.providerPublicId,
      }).lean();

      if (!asset) {
        throw new Error(
          'Cleanup asset ownership could not be verified'
        );
      }

      if (
        !task.providerPublicId.startsWith(
          `shops/${String(task.shopId)}/`
        )
      ) {
        throw new Error(
          'Invalid tenant media ownership'
        );
      }

      const referenced = await ShopModel.exists({
        _id: task.shopId,
        $or: [
          { logoMediaId: task.mediaId },
          { bannerMediaId: task.mediaId },
        ],
      });

      if (
        asset.status === 'ready' ||
        referenced
      ) {
        task.status = 'completed';
        task.lastError = null;
      } else {
        if (asset.status === 'pending') {
          throw new Error(
            'Pending upload requires reconciliation'
          );
        }

        if (asset.provider !== env.MEDIA_PROVIDER) {
          throw new Error(
            'Media provider configuration mismatch'
          );
        }

        if (
  asset.updatedAt &&
  Date.now() -
    new Date(asset.updatedAt).getTime() <
    15 * 60_000
) {
  throw new Error(
    'Media cleanup grace period is active'
  );
}

        await provider.remove(task.providerPublicId);

        await MediaAssetModel.updateOne(
          {
            _id: task.mediaId,
            shopId: task.shopId,
            status: { $ne: 'ready' },
          },
          {
            $set: { status: 'deleted' },
            $unset: { uploadTokenHash: 1 },
          }
        );

        task.status = 'completed';
        task.lastError = null;
      }
    } catch (error) {
      task.status = 'failed';

      task.lastError =
        error instanceof Error
          ? error.message.slice(0, 500)
          : 'Unknown cleanup error';

      task.nextAttemptAt = new Date(
        Date.now() +
        Math.min(
          3_600_000,
          1000 * 2 ** Math.min(task.attempts ?? 1, 12)
        )
      );
    }

    task.claimedUntil = null;

    await task.save();
  }

  return processed;
}
export async function queueResourceMediaCleanup(
  shopId: string,
  resourceType: 'product' | 'category' | 'shop_logo' | 'shop_banner',
  resourceId: string,
  session: ClientSession
) {
  const assets = await MediaAssetModel.find({
    shopId,
    resourceType,
    resourceId,
    status: { $in: ['ready', 'pending'] },
  }).session(session);

  for (const asset of assets) {
    const referenced = await ShopModel.exists({
  _id: shopId,
  $or: [
    { logoMediaId: asset._id },
    { bannerMediaId: asset._id },
  ],
}).session(session);

if (referenced) {
  throw new AppError(
    409,
    'Image is used in shop branding. Remove the branding reference first.',
    'MEDIA_IN_USE'
  );
}
    await MediaAssetModel.updateOne(
      {
        _id: asset._id,
        shopId,
        status: { $in: ['ready', 'pending'] },
      },
      {
        $set: { status: 'cleanup_pending' },
        $unset: { uploadTokenHash: 1 },
      },
      { session }
    );

    await MediaCleanupModel.updateOne(
      {
        mediaId: asset._id,
        shopId,
        status: {
          $in: ['pending', 'processing', 'failed'],
        },
      },
      {
        $setOnInsert: {
          shopId,
          mediaId: asset._id,
          providerPublicId: asset.providerPublicId,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: new Date(),
        },
      },
      {
        upsert: true,
        session,
      }
    );
  }

  if (assets.length > 0) {
  await MediaQuotaModel.updateOne(
    {
      shopId,
      resourceType,
      resourceId,
    },
    {
      $set: { readyImages: 0 },
    },
    { session }
  );
}   

  return assets.length;
}

export async function queueBrandingMediaCleanup(
  shopId: string,
  mediaId: string,
  resourceType: 'shop_logo' | 'shop_banner',
  session: ClientSession
) {
  const referenced = await ShopModel.exists({
    _id: shopId,
    $or: [
      { logoMediaId: mediaId },
      { bannerMediaId: mediaId },
    ],
  }).session(session);

  if (referenced) return false;

  const asset = await MediaAssetModel.findOneAndUpdate(
    {
      _id: mediaId,
      shopId,
      resourceType,
      resourceId: shopId,
      status: 'ready',
    },
    {
      $set: { status: 'cleanup_pending' },
      $unset: { uploadTokenHash: 1 },
    },
    {
      new: true,
      session,
    }
  );

  if (!asset) return false;

  await MediaQuotaModel.updateOne(
    {
      shopId,
      resourceType,
      resourceId: shopId,
      readyImages: { $gt: 0 },
    },
    {
      $inc: { readyImages: -1 },
    },
    { session }
  );

  await MediaCleanupModel.updateOne(
    {
      shopId,
      mediaId: asset._id,
      status: {
        $in: ['pending', 'processing', 'failed'],
      },
    },
    {
      $setOnInsert: {
        shopId,
        mediaId: asset._id,
        providerPublicId: asset.providerPublicId,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
      },
    },
    {
      upsert: true,
      session,
    }
  );

  return true;
}

export async function reconcileAbandonedMedia(
  limit = 50
) {
  const cutoff = new Date(
    Date.now() - 60 * 60_000
  );

  const assets = await MediaAssetModel.find({
    status: 'pending',
    updatedAt: { $lte: cutoff },
  })
    .sort({ updatedAt: 1 })
    .limit(limit)
    .lean();

  let queued = 0;

  for (const asset of assets) {
    const session =
      await MediaAssetModel.db.startSession();

    try {
      const changed = await session.withTransaction(
        async () => {
          const updated =
            await MediaAssetModel.findOneAndUpdate(
              {
                _id: asset._id,
                shopId: asset.shopId,
                status: 'pending',
                updatedAt: { $lte: cutoff },
              },
              {
                $set: {
                  status: 'cleanup_pending',
                },
                $unset: {
                  uploadTokenHash: 1,
                },
              },
              {
                new: true,
                session,
              }
            );

          if (!updated) return false;

          await MediaCleanupModel.updateOne(
            {
              shopId: updated.shopId,
              mediaId: updated._id,
              status: {
                $in: [
                  'pending',
                  'processing',
                  'failed',
                ],
              },
            },
            {
              $setOnInsert: {
                shopId: updated.shopId,
                mediaId: updated._id,
                providerPublicId:
                  updated.providerPublicId,
                status: 'pending',
                attempts: 0,
                nextAttemptAt: new Date(
                  Date.now() + 15 * 60_000
                ),
              },
            },
            {
              upsert: true,
              session,
            }
          );

          return true;
        }
      );

      if (changed) queued++;
    } finally {
      await session.endSession();
    }
  }

  return queued;
}