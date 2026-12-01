import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { assessCommissions, reconcileCommissionRefunds } from '../modules/billing/billing.service.js';
async function run(): Promise<void> { await connectDatabase(); const assessed = await assessCommissions(); const reversed = await reconcileCommissionRefunds(); logger.info({ assessed, reversed }, 'Commission reconciliation completed'); }
run().catch((error: unknown) => { logger.error({ err: error }, 'Commission reconciliation failed'); process.exitCode = 1; }).finally(async () => disconnectDatabase());
