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
    ],
    censor: '[REDACTED]',
  },
});
