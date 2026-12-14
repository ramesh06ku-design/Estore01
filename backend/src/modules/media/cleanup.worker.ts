import { logger } from '../../config/logger.js';

import {
  processMediaCleanupBatch,
  reconcileAbandonedMedia,
} from './cleanup.service.js';

export function startMediaCleanupWorker() {
  const intervalMs = 5 * 60_000;

  let running: Promise<void> | null = null;
  let stopped = false;

  async function run() {
    const queued =
      await reconcileAbandonedMedia(50);

    const processed =
      await processMediaCleanupBatch(
        undefined,
        50
      );

    if (queued > 0 || processed > 0) {
      logger.info(
        { queued, processed },
        'Automatic media cleanup completed'
      );
    }
  }

  function tick() {
    if (stopped || running) return;

    running = run()
      .catch((error: unknown) => {
        logger.error(
          { err: error },
          'Automatic media cleanup failed'
        );
      })
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(
    tick,
    intervalMs
  );

  timer.unref();

  logger.info(
    { intervalMs },
    'Automatic media cleanup worker started'
  );

  return async function stop() {
    stopped = true;

    clearInterval(timer);

    if (running) {
      await running;
    }
  };
}