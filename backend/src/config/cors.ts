import { corsOrigins, env } from './env.js';

export interface CorsOriginPolicy {
  nodeEnv: 'development' | 'test' | 'production';
  allowedOrigins: string[];
  shopBaseDomain: string;
}

const tenantLabel = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

function effectivePort(url: URL): string {
  if (url.port) return url.port;
  return url.protocol === 'https:' ? '443' : '80';
}

function parsedOrigins(origins: string[]): URL[] {
  return origins.flatMap((origin) => {
    try { return [new URL(origin)]; } catch { return []; }
  });
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  policy: CorsOriginPolicy = {
    nodeEnv: env.NODE_ENV,
    allowedOrigins: corsOrigins,
    shopBaseDomain: env.SHOP_BASE_DOMAIN,
  },
): boolean {
  if (!origin) return true;
  if (policy.allowedOrigins.includes(origin)) return true;
  if (policy.nodeEnv !== 'development') return false;

  let candidate: URL;
  try { candidate = new URL(origin); } catch { return false; }
  if (candidate.origin !== origin || candidate.username || candidate.password) return false;
  if (!['http:', 'https:'].includes(candidate.protocol)) return false;

  const baseDomain = policy.shopBaseDomain.toLowerCase();
  const suffix = `.${baseDomain}`;
  const hostname = candidate.hostname.toLowerCase();
  if (!hostname.endsWith(suffix)) return false;
  const label = hostname.slice(0, -suffix.length);
  if (!tenantLabel.test(label) || label.includes('.')) return false;

  const allowedPorts = parsedOrigins(policy.allowedOrigins)
    .filter((allowed) => allowed.protocol === candidate.protocol && (
      allowed.hostname.toLowerCase() === baseDomain
      || allowed.hostname.toLowerCase().endsWith(suffix)
    ))
    .map(effectivePort);
  return allowedPorts.includes(effectivePort(candidate));
}
