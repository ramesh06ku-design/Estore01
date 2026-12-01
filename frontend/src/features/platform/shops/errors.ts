import { ApiError } from '@/services/api/client';

export function createShopFieldError(error: unknown): { field: 'slug' | 'owner.email'; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code.includes('SLUG') || error.code === 'DUPLICATE_KEY') return { field: 'slug', message: 'This subdomain is already registered' };
  if (error.code.includes('EMAIL')) return { field: 'owner.email', message: 'This owner email is already in use for the new shop' };
  return null;
}
