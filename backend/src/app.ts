import cors from 'cors';
import express, { type Request } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { AppError } from './common/errors/app-error.js';
import { errorHandler } from './common/middleware/error-handler.js';
import { notFound } from './common/middleware/not-found.js';
import { requestContext } from './common/middleware/request-context.js';
import { env } from './config/env.js';
import { isCorsOriginAllowed } from './config/cors.js';
import apiRouter from './routes/index.js';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY === 'true');
app.use(requestContext);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (isCorsOriginAllowed(origin)) callback(null, true);
    else callback(new AppError(403, 'Origin is not allowed', 'CORS_ORIGIN_DENIED'));
  },
  credentials: false,
  maxAge: 600,
}));
app.use(rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests; try again later' },
  }),
}));
const mediaUploadJsonParser = express.json({
  limit: '15mb',
  strict: true,
});

const defaultJsonParser = express.json({
  limit: env.REQUEST_BODY_LIMIT,
  strict: true,
  verify(req, _res, buffer) {
    const request = req as Request;

    if (
      request.originalUrl.startsWith('/api/v1/provider/')
    ) {
      request.rawBody = Buffer.from(buffer);
    }
  },
});

app.use((req, res, next) => {
  const isMediaUpload =
    req.method === 'POST' &&
    /^\/api\/v1\/tenant\/admin\/catalog\/media\/[a-fA-F0-9]{24}\/complete\/?$/.test(
      req.path
    );

  if (isMediaUpload) {
    return mediaUploadJsonParser(req, res, next);
  }

  return defaultJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: false, limit: env.REQUEST_BODY_LIMIT }));
app.use('/api/v1', apiRouter);
app.use(notFound);
app.use(errorHandler);
