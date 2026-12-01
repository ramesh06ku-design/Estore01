export interface PlatformMoneySummary {
  verifiedCustomerCollectionPaise: number;
  successfulCustomerRefundsPaise: number;
  netCustomerCollectionPaise: number;
  verifiedOrderCount: number;
  successfulRefundCount: number;
}

export interface RecentPlatformShop {
  _id: string;
  name: string;
  slug: string;
  status: string;
  planCode: string;
  createdAt: string;
}

export interface PlatformOverview {
  shops: { total: number; active: number; suspended: number; pending: number; byStatus: Record<string, number> };
  identities: { shopAdministrators: number; customers: number };
  catalog: { products: number };
  orders: { totalOrders: number; grossOrderValuePaise: number };
  customerPayments: PlatformMoneySummary;
  platformRevenue: null;
  recentShops: RecentPlatformShop[];
  alerts: {
    pendingShopApprovals: number;
    pendingDirectUpiVerification: number;
    openPaymentExceptions: number;
    openRefundExceptions: number;
    shipmentExceptions: number;
    returnsAwaitingReview: number;
    refundsAwaitingAction: number;
  };
}

export interface PlatformTrends {
  range: { from: string; to: string; timezone: 'Asia/Kolkata'; granularity: 'daily' | 'weekly' | 'monthly' };
  shopRegistrations: Array<{ periodStart: string; count: number }>;
  orders: Array<{ periodStart: string; totalOrders: number; grossOrderValuePaise: number }>;
  customerPayments: PlatformMoneySummary;
  platformRevenue: null;
}

export type DashboardRangeDays = 7 | 30 | 90;
