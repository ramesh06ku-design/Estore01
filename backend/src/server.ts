import { app } from './app.js';
import { closeHttpServer, listenHttpServer } from './common/utils/http-server.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import {
  startMediaCleanupWorker,
} from './modules/media/cleanup.worker.js';

async function main(): Promise<void> {
  await connectDatabase();
  let server: Awaited<ReturnType<typeof listenHttpServer>>;
  try {
    server = await listenHttpServer(app, env.PORT);
  } catch (error) {
    try {
      await disconnectDatabase();
    } catch (disconnectError) {
      logger.error({ err: disconnectError }, 'Database cleanup after startup failure failed');
    }
    throw error;
  }

  logger.info({ port: env.PORT }, 'API listening');
  let closing = false;

  const stopMediaCleanupWorker =
  process.env.MEDIA_CLEANUP_ENABLED === 'true'
    ? startMediaCleanupWorker()
    : async () => {};

  async function shutdown(signal: string, exitCode = 0): Promise<void> {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'Shutting down');

    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out');
      server.closeAllConnections();
      process.exitCode = 1;
    }, 10_000);
    forceTimer.unref();

    try {
      await closeHttpServer(server);
await stopMediaCleanupWorker();
await disconnectDatabase();
      process.exitCode = exitCode;
    } catch (error) {
      logger.error({ err: error }, 'Graceful shutdown failed');
      process.exitCode = 1;
    } finally {
      clearTimeout(forceTimer);
    }
  }

  server.on('error', (error) => {
    logger.error({ err: error }, 'HTTP server error');
    void shutdown('server_error', 1);
  });
  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
  process.once('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    void shutdown('uncaughtException', 1);
  });
  process.once('unhandledRejection', (error) => {
    logger.fatal({ err: error }, 'Unhandled rejection');
    void shutdown('unhandledRejection', 1);
  });
}

main().catch((error: unknown) => {
  const addressInUse = error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
  if (addressInUse) logger.fatal({ err: error, port: env.PORT }, `Port ${env.PORT} is already in use; stop the existing process or configure a different PORT`);
  else logger.fatal({ err: error }, 'Startup failed');
  process.exitCode = 1;
});
