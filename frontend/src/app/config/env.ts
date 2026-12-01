import { z } from 'zod';

const environmentSchema = z.object({
  VITE_API_BASE_URL: z.string().min(1).default('/api/v1'),
  VITE_PLATFORM_HOST: z.string().min(1).default('localhost'),
  VITE_TENANT_BASE_DOMAIN: z.string().min(1).default('localhost'),
});

const parsed = environmentSchema.safeParse(import.meta.env);
if (!parsed.success) throw new Error('Invalid frontend environment configuration');

export const frontendEnv = parsed.data;
