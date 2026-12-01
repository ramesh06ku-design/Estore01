import type { AuthDomain, PersistedSession } from './types';

function key(domain: AuthDomain): string {
  return `estore:${window.location.hostname}:${domain}:session`;
}

export function readPersistedSession(domain: AuthDomain): PersistedSession | null {
  try {
    const raw = window.sessionStorage.getItem(key(domain));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PersistedSession>;
    if (!value.refreshToken || !value.principal) return null;
    return value as PersistedSession;
  } catch {
    return null;
  }
}

export function writePersistedSession(domain: AuthDomain, session: PersistedSession): void {
  window.sessionStorage.setItem(key(domain), JSON.stringify(session));
}

export function removePersistedSession(domain: AuthDomain): void {
  window.sessionStorage.removeItem(key(domain));
}
