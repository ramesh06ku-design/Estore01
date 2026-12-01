import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { processShipmentReconciliationBatch } from '../modules/shipments/shipment.service.js';

async function run(): Promise<void> {
  await connectDatabase();
  const result = await processShipmentReconciliationBatch();
  logger.info(result, 'Shipment reconciliation batch completed');
}
run().catch((error: unknown) => {
  logger.error({ err: error }, 'Shipment reconciliation worker failed');
  process.exitCode = 1;
}).finally(disconnectDatabase);
