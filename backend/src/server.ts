import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

async function main(): Promise<void> {
  await connectDatabase();
  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'API listening'));
  let closing = false;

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

    server.close(async (error) => {
      try {
        await disconnectDatabase();
        process.exitCode = error ? 1 : exitCode;
        if (error) logger.error({ err: error }, 'HTTP server shutdown failed');
      } catch (disconnectError) {
        logger.error({ err: disconnectError }, 'Database shutdown failed');
        process.exitCode = 1;
      } finally {
        clearTimeout(forceTimer);
      }
    });
  }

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
  logger.fatal({ err: error }, 'Startup failed');
  process.exitCode = 1;
});
