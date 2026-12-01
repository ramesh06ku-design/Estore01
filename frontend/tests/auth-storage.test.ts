import { afterEach, describe, expect, it } from 'vitest';
import { readPersistedSession, removePersistedSession, writePersistedSession } from '@/services/auth/storage';
import type { PersistedSession } from '@/services/auth/types';

const platformSession: PersistedSession = {
  refreshToken: 'platform-refresh',
  principal: {
    id: 'platform-1',
    email: 'admin@example.test',
    displayName: 'Demo Admin',
    emailVerified: true,
    role: 'super_admin',
  },
};

afterEach(() => window.sessionStorage.clear());

describe('authentication session storage', () => {
  it('isolates sessions by authentication domain', () => {
    writePersistedSession('platform', platformSession);

    expect(readPersistedSession('platform')).toEqual(platformSession);
    expect(readPersistedSession('customer')).toBeNull();
    expect(readPersistedSession('shop_member')).toBeNull();
  });

  it('removes only the requested authentication domain', () => {
    writePersistedSession('platform', platformSession);
    writePersistedSession('customer', {
      ...platformSession,
      refreshToken: 'customer-refresh',
      principal: { ...platformSession.principal, id: 'customer-1', role: 'customer' },
    });

    removePersistedSession('platform');

    expect(readPersistedSession('platform')).toBeNull();
    expect(readPersistedSession('customer')?.refreshToken).toBe('customer-refresh');
  });

  it('rejects malformed stored session data', () => {
    window.sessionStorage.setItem(`estore:${window.location.hostname}:platform:session`, '{not-json');
    expect(readPersistedSession('platform')).toBeNull();
  });
});
