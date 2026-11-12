import { afterAll, afterEach, beforeAll } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.SHOP_BASE_DOMAIN = 'localhost';
process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-longer-than-thirty-two-characters';
process.env.BCRYPT_ROUNDS = '4';
process.env.RATE_LIMIT_MAX = '1000';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.CASHFREE_ENABLED = 'true';
process.env.CASHFREE_ENVIRONMENT = 'sandbox';
process.env.CASHFREE_CLIENT_ID = 'test-cashfree-client';
process.env.CASHFREE_CLIENT_SECRET = 'test-cashfree-secret';
process.env.RAZORPAY_ENABLED = 'false';
process.env.MONGOMS_DOWNLOAD_DIR = resolve(process.cwd(), '.cache', 'mongodb-binaries');

const databasePath = resolve(process.cwd(), '.cache', 'mongodb-data', randomUUID());
await mkdir(databasePath, { recursive: true });
const mongoServer = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  instanceOpts: [{ dbPath: databasePath }],
});
process.env.MONGODB_URI = mongoServer.getUri('estore_test');

beforeAll(async () => {
  const { connectDatabase } = await import('../src/config/database.js');
  await connectDatabase();
});

afterEach(async () => {
  const { default: mongoose } = await import('mongoose');
  const { clearDevelopmentEmails } = await import('../src/integrations/email/email.provider.js');
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
  clearDevelopmentEmails();
});

afterAll(async () => {
  const { disconnectDatabase } = await import('../src/config/database.js');
  await disconnectDatabase();
  await mongoServer.stop();
  await rm(databasePath, { recursive: true, force: true });
});
