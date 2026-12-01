import { frontendEnv } from './env';

export interface FrontendTenant {
  hostname: string;
  slug: string | null;
  isPlatformHost: boolean;
}

export function resolveFrontendTenant(hostname: string): FrontendTenant {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  const base = frontendEnv.VITE_TENANT_BASE_DOMAIN.toLowerCase();
  const platformHost = frontendEnv.VITE_PLATFORM_HOST.toLowerCase();
  const suffix = `.${base}`;
  const slug = normalized.endsWith(suffix) ? normalized.slice(0, -suffix.length) : null;

  return {
    hostname: normalized,
    slug: slug && !slug.includes('.') ? slug : null,
    isPlatformHost: normalized === platformHost || normalized === '127.0.0.1',
  };
}

export function currentTenant(): FrontendTenant {
  return resolveFrontendTenant(window.location.hostname);
}
