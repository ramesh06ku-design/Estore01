import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { processRefundReconciliationBatch } from '../modules/refunds/refund.service.js';

async function run(): Promise<void> {
  await connectDatabase();
  const processed = await processRefundReconciliationBatch();
  logger.info({ processed }, 'Refund reconciliation batch completed');
}
run().catch((error: unknown) => { logger.error({ err: error }, 'Refund reconciliation failed'); process.exitCode = 1; }).finally(async () => disconnectDatabase());
