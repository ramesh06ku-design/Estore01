import { afterAll, afterEach, beforeAll } from 'vitest';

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
process.env.GATEWAY_REFUNDS_ENABLED = 'true';
process.env.SHIPROCKET_MODE = 'disabled';
process.env.SHIPROCKET_WEBHOOK_TOKEN = 'test-shiprocket-webhook-token';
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
});
