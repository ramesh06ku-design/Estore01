import 'dotenv/config';
import { z } from 'zod';

const developmentSecret = 'development-only-change-this-secret-32-chars';
const developmentTokenSecret = 'development-token-hash-secret-change-me';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/estore_website'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:5173'),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SHOP_BASE_DOMAIN: z.string().min(1).default('localhost').transform((value) => value.toLowerCase().replace(/^\.|\.$/g, '')),
  JWT_ACCESS_SECRET: z.string().min(32).default(developmentSecret),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  TOKEN_HASH_SECRET: z.string().min(32).default(developmentTokenSecret),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  MEMBER_INVITATION_TTL_HOURS: z.coerce.number().int().min(1).max(336).default(72),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  EMAIL_PROVIDER: z.enum(['development', 'disabled', 'http']).default('development'),
  EMAIL_FROM: z.string().email().default('no-reply@estore.local'),
  PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  MAX_VARIANTS_PER_PRODUCT: z.coerce.number().int().min(1).max(500).default(100),
  MEDIA_PROVIDER: z.enum(['development', 'cloudinary']).default('development'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  EMAIL_HTTP_ENDPOINT: z.string().url().optional(),
  EMAIL_HTTP_API_KEY: z.string().min(16).optional(),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  REQUEST_BODY_LIMIT: z.string().regex(/^\d+(?:b|kb|mb)$/i).default('100kb'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(200),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

export const env = parsed.data;

if (env.NODE_ENV === 'production') {
  if (env.MONGODB_URI.includes('127.0.0.1') || env.MONGODB_URI.includes('localhost')) {
    throw new Error('MONGODB_URI must point to the production database');
  }
  if (env.JWT_ACCESS_SECRET === developmentSecret) {
    throw new Error('JWT_ACCESS_SECRET must be explicitly configured in production');
  }
  if (env.TOKEN_HASH_SECRET === developmentTokenSecret) {
    throw new Error('TOKEN_HASH_SECRET must be explicitly configured in production');
  }
  if (env.EMAIL_PROVIDER === 'development') {
    throw new Error('EMAIL_PROVIDER must be explicitly configured for production');
  }
  if (env.CORS_ORIGINS.includes('localhost')) {
    throw new Error('CORS_ORIGINS must be explicitly configured for production');
  }
}

if (env.EMAIL_PROVIDER === 'http' && (!env.EMAIL_HTTP_ENDPOINT || !env.EMAIL_HTTP_API_KEY)) {
  throw new Error('EMAIL_HTTP_ENDPOINT and EMAIL_HTTP_API_KEY are required for the http email provider');
}
if (env.MEDIA_PROVIDER === 'cloudinary' && (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET)) {
  throw new Error('Cloudinary credentials are required when MEDIA_PROVIDER=cloudinary');
}

export const corsOrigins = env.CORS_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean);
