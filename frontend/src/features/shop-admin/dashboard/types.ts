export type Granularity = "daily" | "weekly" | "monthly";
export interface DashboardRange {
  from: string;
  to: string;
  granularity: Granularity;
}
export interface OverviewData {
  orders: {
    totalOrders: number;
    grossOrderValuePaise: number;
    statusCounts: Array<{ status: string; count: number }>;
  };
  financials: {
    verifiedCollectedPaise: number;
    successfulRefundsPaise: number;
    netCollectedPaise: number;
  };
  customers: { total: number };
  products: { active: number; draft: number };
  inventory: { lowStock: number; outOfStock: number };
  operations: {
    pendingDirectUpiVerification: number;
    openPaymentExceptions: number;
    openRefundExceptions: number;
    pendingShipments: number;
    pendingReturns: number;
  };
}
export interface SalesData {
  range: DashboardRange & { timezone: "Asia/Kolkata" };
  summary: {
    totalOrders: number;
    grossOrderValuePaise: number;
    averageOrderValuePaise: number;
    verifiedCollectedPaise: number;
    successfulRefundsPaise: number;
    netCollectedPaise: number;
  };
  orderSeries: Array<{
    periodStart: string;
    totalOrders: number;
    grossOrderValuePaise: number;
  }>;
  paymentSeries: Array<{
    periodStart: string;
    amountPaise: number;
    orderCount: number;
  }>;
  refundSeries: Array<{
    periodStart: string;
    amountPaise: number;
    refundCount: number;
  }>;
  paymentMethodBreakdown: Array<{
    method: string;
    amountPaise: number;
    orderCount: number;
  }>;
  orderStatusDistribution: Array<{ status: string; count: number }>;
  topSellingProducts: Array<{
    productId: string;
    name: string;
    sku?: string;
    quantity: number;
    grossSalesPaise: number;
  }>;
}
export interface InventoryRow {
  _id: string;
  productId: string;
  variantId?: string;
  productName?: string;
  productStatus?: string;
  stockOnHand: number;
  reservedStock: number;
  availableStock: number;
  damagedStock: number;
  nonResellableStock: number;
  lowStockThreshold: number;
}
export interface InventoryData {
  range: { from: string; to: string; timezone: "Asia/Kolkata" };
  totals: {
    stockOnHand: number;
    reservedStock: number;
    availableStock: number;
    damagedStock: number;
    nonResellableStock: number;
  };
  lowStock: InventoryRow[];
  outOfStock: InventoryRow[];
  movementSummary: Array<{
    reason: string;
    bucket: string;
    movementCount: number;
    netDelta: number;
    quantity: number;
  }>;
  publicationQuota: {
    used: number;
    limit: number;
    remaining: number;
    overLimit: boolean;
  };
  nextCursor: string | null;
}
export interface DashboardOrder {
  _id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalPaise: number;
  paymentMethod: string;
  customerId: string;
  createdAt: string;
}
export interface OrdersData {
  recentOrders: DashboardOrder[];
  awaitingPaymentVerification: DashboardOrder[];
  requiringFulfillment: DashboardOrder[];
  partiallyShipped: DashboardOrder[];
  nextCursor: string | null;
}
export interface AlertsData {
  alerts: Array<{
    code: string;
    severity: "critical" | "warning" | "info";
    count: number;
  }>;
  total: number;
}
