import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { releaseExpiredReservations } from '../modules/orders/order.service.js';

async function run(): Promise<void> {
  await connectDatabase();
  const processed = await releaseExpiredReservations();
  logger.info({ processed }, 'Reservation expiry batch completed');
}
run().catch((error: unknown) => {
  logger.error({ err: error }, 'Reservation expiry worker failed');
  process.exitCode = 1;
}).finally(disconnectDatabase);
