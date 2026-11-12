import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { hashPassword } from '../modules/auth/password.js';
import { PlatformAdminModel } from '../modules/auth/platform-admin.model.js';
import { superAdminProvisionSchema } from '../modules/auth/auth.validation.js';

async function run(): Promise<void> {
  const input = superAdminProvisionSchema.parse({
    email: process.env.SUPER_ADMIN_EMAIL,
    password: process.env.SUPER_ADMIN_PASSWORD,
    displayName: process.env.SUPER_ADMIN_NAME ?? 'Platform Administrator',
  });
  await connectDatabase();
  const passwordHash = await hashPassword(input.password);
  await PlatformAdminModel.create({
    emailNormalized: input.email,
    passwordHash,
    displayName: input.displayName,
  });
  logger.info({ email: input.email }, 'Super admin created');
}

run()
  .catch((error: unknown) => {
    logger.error({ err: error }, 'Could not create super admin');
    process.exitCode = 1;
  })
  .finally(async () => disconnectDatabase());
