import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'estore-website-api', environment: env.NODE_ENV },
  redact: {
    paths: [
      'req.headers.authorization',
      'headers.authorization',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.upiId',
      '*.bankAccount',
      '*.apiKey',
      '*.apiSecret',
      '*.clientSecret',
      '*.webhookSecret',
      '*.webhookToken',
      '*.shiprocketPassword',
      'req.headers.x-client-secret',
      'headers.x-client-secret',
      'req.headers.x-api-key',
      'headers.x-api-key',
    ],
    censor: '[REDACTED]',
  },
});
