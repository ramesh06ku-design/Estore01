import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { processSubscriptionTransitions } from '../modules/billing/billing.service.js';
async function run(): Promise<void> { await connectDatabase(); logger.info(await processSubscriptionTransitions(new Date()), 'Subscription transitions completed'); }
run().catch((error: unknown) => { logger.error({ err: error }, 'Subscription transition worker failed'); process.exitCode = 1; }).finally(async () => disconnectDatabase());
