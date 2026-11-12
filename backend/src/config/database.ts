import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

mongoose.connection.on('error', (error) => logger.error({ err: error }, 'MongoDB connection error'));
mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));

export async function connectDatabase(): Promise<void> {
  mongoose.set('autoIndex', env.NODE_ENV !== 'production');
  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 20,
    minPoolSize: 1,
  });
  await mongoose.connection.db?.admin().ping();
  logger.info('MongoDB connected');
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export function databaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function checkDatabase(): Promise<boolean> {
  if (!databaseReady()) return false;
  try {
    await mongoose.connection.db?.admin().ping();
    return true;
  } catch (error) {
    logger.warn({ err: error }, 'MongoDB readiness check failed');
    return false;
  }
}
