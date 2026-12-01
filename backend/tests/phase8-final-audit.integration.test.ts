import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { processMediaCleanupBatch } from '../src/modules/media/cleanup.service.js';
import { MediaCleanupModel } from '../src/modules/media/media-cleanup.model.js';
import { MediaAssetModel } from '../src/modules/media/media.model.js';

describe('Phase 8 final backend audit regressions', () => {
  it('recovers an expired media-cleanup claim after worker interruption', async () => {
    const shopId = new Types.ObjectId(); const mediaId = new Types.ObjectId();
    await MediaAssetModel.create({ _id: mediaId, shopId, resourceType: 'product', resourceId: new Types.ObjectId(), provider: 'development', providerPublicId: 'expired-claim', status: 'cleanup_pending' });
    const task = await MediaCleanupModel.create({ shopId, mediaId, providerPublicId: 'expired-claim', status: 'processing', claimedUntil: new Date(0), attempts: 1 });
    let removals = 0; const provider = { authorize: async () => ({}), inspect: async () => ({ mimeType: 'image/png', bytes: 1, deliveryUrl: 'development://unused' }), remove: async () => { removals += 1; } };
    expect(await processMediaCleanupBatch(provider, 1)).toBe(1);
    expect(removals).toBe(1);
    expect((await MediaCleanupModel.findById(task._id).lean())?.status).toBe('completed');
    expect((await MediaAssetModel.findById(mediaId).lean())?.status).toBe('deleted');
  });
});
