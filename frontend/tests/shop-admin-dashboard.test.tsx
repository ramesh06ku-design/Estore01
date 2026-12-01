import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { getAlerts, getInventory, getOrders, getOverview, getSales } from '@/features/shop-admin/dashboard/api';
import { customRange, istDate, rangeForPreset } from '@/features/shop-admin/dashboard/date-range';
import { MerchantDashboardView } from '@/features/shop-admin/dashboard/merchant-dashboard-view';
import type { AlertsData, InventoryData, OrdersData, OverviewData, SalesData } from '@/features/shop-admin/dashboard/types';

const overview: OverviewData = {
  orders: { totalOrders: 3, grossOrderValuePaise: 165000, statusCounts: [{ status: 'confirmed', count: 2 }] },
  financials: { verifiedCollectedPaise: 140000, successfulRefundsPaise: 10000, netCollectedPaise: 130000 },
  customers: { total: 2 }, products: { active: 4, draft: 1 }, inventory: { lowStock: 1, outOfStock: 0 },
  operations: { pendingDirectUpiVerification: 1, openPaymentExceptions: 0, openRefundExceptions: 0, pendingShipments: 2, pendingReturns: 0 },
};
const sales: SalesData = {
  range: { from: '2026-11-01', to: '2026-11-29', timezone: 'Asia/Kolkata', granularity: 'daily' },
  summary: { totalOrders: 3, grossOrderValuePaise: 165000, averageOrderValuePaise: 55000, verifiedCollectedPaise: 140000, successfulRefundsPaise: 10000, netCollectedPaise: 130000 },
  orderSeries: [{ periodStart: '2026-11-10T18:30:00.000Z', totalOrders: 3, grossOrderValuePaise: 165000 }],
  paymentSeries: [{ periodStart: '2026-11-10T18:30:00.000Z', amountPaise: 140000, orderCount: 2 }],
  refundSeries: [{ periodStart: '2026-11-10T18:30:00.000Z', amountPaise: 10000, refundCount: 1 }],
  paymentMethodBreakdown: [{ method: 'direct_upi', amountPaise: 140000, orderCount: 2 }],
  orderStatusDistribution: [{ status: 'confirmed', count: 2 }, { status: 'payment_review', count: 1 }],
  topSellingProducts: [],
};
const inventory: InventoryData = {
  range: { from: '2026-11-01', to: '2026-11-29', timezone: 'Asia/Kolkata' },
  totals: { stockOnHand: 20, reservedStock: 3, availableStock: 17, damagedStock: 1, nonResellableStock: 2 },
  lowStock: [], outOfStock: [], movementSummary: [], publicationQuota: { used: 4, limit: 10, remaining: 6, overLimit: false }, nextCursor: null,
};
const orders: OrdersData = {
  recentOrders: [{ _id: 'order-id', orderNumber: 'ORD-1001', status: 'confirmed', paymentStatus: 'paid', fulfillmentStatus: 'unfulfilled', totalPaise: 75000, paymentMethod: 'direct_upi', customerId: 'customer-0123456789', createdAt: '2026-11-11T08:00:00.000Z' }],
  awaitingPaymentVerification: [], requiringFulfillment: [], partiallyShipped: [], nextCursor: null,
};
const alerts: AlertsData = { alerts: [{ code: 'direct_upi_review', severity: 'warning', count: 1 }], total: 1 };

describe('shop admin dashboard date ranges and API contracts', () => {
  it('uses Asia/Kolkata calendar dates and inclusive preset ranges', () => {
    expect(istDate(new Date('2026-11-28T19:00:00.000Z'))).toBe('2026-11-29');
    expect(rangeForPreset('7d', '2026-11-29')).toEqual({ from: '2026-11-23', to: '2026-11-29', granularity: 'daily' });
    expect(rangeForPreset('month', '2026-11-29').from).toBe('2026-11-01');
    expect(customRange('2026-01-01', '2026-11-29').granularity).toBe('monthly');
  });

  it('calls only bounded, tenant-admin dashboard endpoints', async () => {
    const calls: Array<{ domain: 'shop_member'; path: string }> = [];
    const request = <T,>(domain: 'shop_member', path: string): Promise<T> => { calls.push({ domain, path }); return Promise.resolve(undefined as T); };
    const range = { from: '2026-11-01', to: '2026-11-29', granularity: 'daily' as const };
    await Promise.all([getOverview(request), getSales(request, range), getInventory(request, range), getOrders(request), getAlerts(request)]);
    expect(calls.map((call) => call.path)).toEqual([
      '/tenant/admin/dashboard/overview',
      '/tenant/admin/dashboard/sales?from=2026-11-01&to=2026-11-29&granularity=daily',
      '/tenant/admin/dashboard/inventory?from=2026-11-01&to=2026-11-29&limit=8',
      '/tenant/admin/dashboard/orders?limit=8',
      '/tenant/admin/dashboard/alerts?limit=20',
    ]);
    expect(calls.every((call) => call.domain === 'shop_member')).toBe(true);
  });
});

describe('MerchantDashboardView', () => {
  it('renders verified financial definitions and tenant operational data', () => {
    render(<MemoryRouter><MerchantDashboardView overview={overview} sales={sales} inventory={inventory} orders={orders} alerts={alerts} lastUpdated={Date.parse('2026-11-29T08:00:00.000Z')} refreshing={false} onRefresh={vi.fn()} /></MemoryRouter>);
    expect(screen.getByText('Net verified collections')).toBeInTheDocument();
    expect(screen.getByText('Collections less refunds; not profit')).toBeInTheDocument();
    expect(screen.getAllByText('₹1,300').length).toBeGreaterThan(0);
    expect(screen.getByText('ORD-1001')).toBeInTheDocument();
    expect(screen.getByText('…23456789')).toBeInTheDocument();
    expect(screen.getByText('Direct UPI payments awaiting verification')).toBeInTheDocument();
    expect(screen.queryByText('customer-0123456789')).not.toBeInTheDocument();
  });

  it('renders legitimate empty states without fabricated activity', () => {
    const emptyOverview: OverviewData = { ...overview, orders: { totalOrders: 0, grossOrderValuePaise: 0, statusCounts: [] }, customers: { total: 0 }, products: { active: 0, draft: 0 }, inventory: { lowStock: 0, outOfStock: 0 }, operations: { pendingDirectUpiVerification: 0, openPaymentExceptions: 0, openRefundExceptions: 0, pendingShipments: 0, pendingReturns: 0 } };
    const emptySales: SalesData = { ...sales, summary: { totalOrders: 0, grossOrderValuePaise: 0, averageOrderValuePaise: 0, verifiedCollectedPaise: 0, successfulRefundsPaise: 0, netCollectedPaise: 0 }, orderSeries: [], paymentSeries: [], refundSeries: [], paymentMethodBreakdown: [], orderStatusDistribution: [] };
    render(<MemoryRouter><MerchantDashboardView overview={emptyOverview} sales={emptySales} inventory={{ ...inventory, totals: { stockOnHand: 0, reservedStock: 0, availableStock: 0, damagedStock: 0, nonResellableStock: 0 } }} orders={{ ...orders, recentOrders: [] }} alerts={{ alerts: [], total: 0 }} lastUpdated={0} refreshing={false} onRefresh={vi.fn()} /></MemoryRouter>);
    expect(screen.getAllByText('No sales activity in this period.').length).toBeGreaterThan(0);
    expect(screen.getByText('No active operational alerts.')).toBeInTheDocument();
    expect(screen.getByText('No orders have been placed yet.')).toBeInTheDocument();
    expect(screen.getByText('No order status activity.')).toBeInTheDocument();
    expect(screen.getByText('No verified payment methods.')).toBeInTheDocument();
  });
});
