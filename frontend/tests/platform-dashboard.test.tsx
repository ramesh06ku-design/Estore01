import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PlatformDashboardView } from '@/features/platform/dashboard/platform-dashboard-view';
import type { PlatformOverview, PlatformTrends } from '@/features/platform/dashboard/types';

const overview: PlatformOverview = {
  shops: { total: 4, active: 2, suspended: 1, pending: 1, byStatus: { active: 2, suspended: 1, pending: 1 } },
  identities: { shopAdministrators: 6, customers: 12 },
  catalog: { products: 22 },
  orders: { totalOrders: 7, grossOrderValuePaise: 123450 },
  customerPayments: { verifiedCustomerCollectionPaise: 100000, successfulCustomerRefundsPaise: 10000, netCustomerCollectionPaise: 90000, verifiedOrderCount: 5, successfulRefundCount: 1 },
  platformRevenue: null,
  recentShops: [{ _id: 'shop-1', name: 'Demo Store', slug: 'demo-store', status: 'active', planCode: 'free', createdAt: '2026-11-26T08:00:00.000Z' }],
  alerts: { pendingShopApprovals: 1, pendingDirectUpiVerification: 0, openPaymentExceptions: 2, openRefundExceptions: 0, shipmentExceptions: 0, returnsAwaitingReview: 0, refundsAwaitingAction: 0 },
};

const trends: PlatformTrends = {
  range: { from: '2026-11-01', to: '2026-11-30', timezone: 'Asia/Kolkata', granularity: 'daily' },
  shopRegistrations: [{ periodStart: '2026-11-01T00:00:00.000Z', count: 1 }, { periodStart: '2026-11-02T00:00:00.000Z', count: 2 }],
  orders: [],
  customerPayments: overview.customerPayments,
  platformRevenue: null,
};

function renderDashboard(overrides: { overview?: PlatformOverview; trends?: PlatformTrends } = {}) {
  const onRangeChange = vi.fn();
  const onRefresh = vi.fn();
  render(<MemoryRouter><PlatformDashboardView overview={overrides.overview ?? overview} trends={overrides.trends ?? trends} rangeDays={30} onRangeChange={onRangeChange} lastUpdated={Date.parse('2026-11-26T08:00:00.000Z')} refreshing={false} onRefresh={onRefresh} /></MemoryRouter>);
  return { onRangeChange, onRefresh };
}

describe('PlatformDashboardView', () => {
  it('renders actual backend metrics and labels merchant commerce separately from platform revenue', () => {
    renderDashboard();
    expect(screen.getByText('Total shops')).toBeInTheDocument();
    expect(screen.getByText('₹1,234.50')).toBeInTheDocument();
    expect(screen.getByText('₹900')).toBeInTheDocument();
    expect(screen.getByText('Platform revenue unavailable')).toBeInTheDocument();
    expect(screen.getByText(/not EStore platform revenue/i)).toBeInTheDocument();
  });

  it('shows only non-zero operational alerts and preserves legitimate zero states', () => {
    renderDashboard();
    expect(screen.getByText('Pending shop approvals')).toBeInTheDocument();
    expect(screen.getByText('Payment exceptions')).toBeInTheDocument();
    expect(screen.queryByText('Direct UPI verifications')).not.toBeInTheDocument();

    const zeroAlerts = { ...overview, alerts: Object.fromEntries(Object.keys(overview.alerts).map((key) => [key, 0])) as PlatformOverview['alerts'] };
    render(<MemoryRouter><PlatformDashboardView overview={zeroAlerts} trends={trends} rangeDays={30} onRangeChange={vi.fn()} lastUpdated={0} refreshing={false} onRefresh={vi.fn()} /></MemoryRouter>);
    expect(screen.getByText('No active operational alerts.')).toBeInTheDocument();
  });

  it('supports backend-compatible range selection and manual refresh', async () => {
    const user = userEvent.setup();
    const { onRangeChange, onRefresh } = renderDashboard();
    await user.click(screen.getByRole('button', { name: '7 days' }));
    await user.click(screen.getByRole('button', { name: 'Refresh data' }));
    expect(onRangeChange).toHaveBeenCalledWith(7);
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('renders bounded recent shops and empty trend data without inventing history', () => {
    renderDashboard({ overview: { ...overview, recentShops: [] }, trends: { ...trends, shopRegistrations: [] } });
    expect(screen.getByText('No shops have been registered yet.')).toBeInTheDocument();
    expect(screen.getByText('No shop registrations in this period.')).toBeInTheDocument();
  });
});
