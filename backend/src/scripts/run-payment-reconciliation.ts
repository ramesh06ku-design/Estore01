import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { processPaymentReconciliationBatch, processPaymentWebhookRetryBatch } from '../modules/payments/payment.service.js';

async function run(): Promise<void> {
  await connectDatabase();
  const reconciled = await processPaymentReconciliationBatch();
  const webhooks = await processPaymentWebhookRetryBatch();
  logger.info({ reconciled, webhooks }, 'Payment reconciliation batch completed');
}
run().catch((error: unknown) => {
  logger.error({ err: error }, 'Payment reconciliation worker failed');
  process.exitCode = 1;
}).finally(disconnectDatabase);
