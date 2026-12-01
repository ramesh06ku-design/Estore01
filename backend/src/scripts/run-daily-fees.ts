import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { assessDailyFees } from '../modules/billing/billing.service.js';
const billingDate = process.argv[2] ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
async function run(): Promise<void> { await connectDatabase(); logger.info(await assessDailyFees(billingDate), 'Daily fee assessment completed'); }
run().catch((error: unknown) => { logger.error({ err: error }, 'Daily fee assessment failed'); process.exitCode = 1; }).finally(async () => disconnectDatabase());
