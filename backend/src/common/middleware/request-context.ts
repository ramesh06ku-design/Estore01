import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { logger } from '../../config/logger.js';

export const requestContext: RequestHandler = (req, res, next) => {
  const requestId = req.get('x-request-id')?.slice(0, 128) ?? randomUUID();
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  const startedAt = performance.now();

  res.on('finish', () => {
    logger.info({
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      shopId: req.tenant?.shopId,
    }, 'Request completed');
  });
  next();
};
