import { describe, expect, it, vi } from 'vitest';
import { getPlatformOverview, getPlatformTrends } from '@/features/platform/dashboard/api';
import { dashboardDateRange, formatPaise } from '@/features/platform/dashboard/format';

describe('platform dashboard contracts', () => {
  it('uses the authenticated platform overview endpoint', async () => {
    const request = vi.fn().mockResolvedValue({ shops: { total: 0 } });
    await getPlatformOverview(request);
    expect(request).toHaveBeenCalledWith('platform', '/platform/admin/dashboard/overview');
  });

  it('passes supported trend filters without inventing client-side analytics', async () => {
    const request = vi.fn().mockResolvedValue({ shopRegistrations: [] });
    await getPlatformTrends(request, { from: '2026-11-01', to: '2026-11-30', granularity: 'daily' });
    expect(request).toHaveBeenCalledWith('platform', '/platform/admin/dashboard/trends?from=2026-11-01&to=2026-11-30&granularity=daily');
  });

  it('formats integer paise and creates inclusive IST date filters', () => {
    expect(formatPaise(123450)).toBe('₹1,234.50');
    expect(formatPaise(0)).toBe('₹0');
    expect(dashboardDateRange(7, new Date('2026-11-27T10:00:00.000Z'))).toEqual({ from: '2026-11-21', to: '2026-11-27' });
  });
});
