import { reservedSubdomains, shopSlugSchema } from './tenant.validation.js';

export function parseShopSlug(host: string, baseDomain: string): string | null {
  const hostname = host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  const base = baseDomain.trim().toLowerCase().replace(/^\.|\.$/g, '');
  if (!hostname || !hostname.endsWith(`.${base}`)) return null;
  const slug = hostname.slice(0, -base.length - 1);
  const parsed = shopSlugSchema.safeParse(slug);
  return parsed.success && !reservedSubdomains.has(slug) ? slug : null;
}
