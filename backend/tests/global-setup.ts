import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const testRuntimeRoot = resolve(tmpdir(), 'estore-website-vitest');
const databasePath = resolve(testRuntimeRoot, 'mongodb-data');

async function removeTestRuntime(): Promise<void> {
  await rm(testRuntimeRoot, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 250,
  });
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  process.env.MONGOMS_DOWNLOAD_DIR = resolve(process.cwd(), '.cache', 'mongodb-binaries');

  // A prior interrupted test run may leave a test-only WiredTiger directory.
  // The fixed OS-temp location keeps it out of the repository and lets the
  // next run remove it before starting a new replica set.
  await removeTestRuntime();
  await mkdir(databasePath, { recursive: true });

  let mongoServer: MongoMemoryReplSet;
  try {
    mongoServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
      instanceOpts: [{ dbPath: databasePath, launchTimeout: 30_000 }],
    });
  } catch (error) {
    await removeTestRuntime();
    throw error;
  }

  process.env.MONGODB_URI = mongoServer.getUri('estore_test');

  return async () => {
    try {
      await mongoServer.stop();
    } finally {
      await removeTestRuntime();
    }
  };
}
