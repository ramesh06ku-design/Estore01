export const queryKeys = {
  tenant: (slug: string) => ["tenant", slug] as const,
  shop: (slug: string) => ["tenant", slug, "shop"] as const,
  platform: ["platform"] as const,
  platformDashboard: {
    all: ["platform", "dashboard"] as const,
    overview: ["platform", "dashboard", "overview"] as const,
    trends: (from: string, to: string, granularity: string) =>
      ["platform", "dashboard", "trends", { from, to, granularity }] as const,
  },
  platformShops: {
    all: ["platform", "shops"] as const,
    directory: (filters: object, cursor?: string) =>
      ["platform", "shops", "directory", filters, cursor ?? null] as const,
    detail: (shopId: string) =>
      ["platform", "shops", "detail", shopId] as const,
    audit: (shopId: string, cursor?: string) =>
      ["platform", "shops", "audit", shopId, cursor ?? null] as const,
  },
  platformPlans: {
    all: ["platform", "billing", "plans"] as const,
    directory: (filters: object, cursor?: string) =>
      [
        "platform",
        "billing",
        "plans",
        "directory",
        filters,
        cursor ?? null,
      ] as const,
    detail: (id: string) =>
      ["platform", "billing", "plans", "detail", id] as const,
  },
  platformSubscriptions: {
    all: ["platform", "billing", "subscriptions"] as const,
    directory: (filters: object, cursor?: string) =>
      [
        "platform",
        "billing",
        "subscriptions",
        "directory",
        filters,
        cursor ?? null,
      ] as const,
    detail: (id: string) =>
      ["platform", "billing", "subscriptions", "detail", id] as const,
  },
  platformBilling: {
    all: ["platform", "billing"] as const,
    overview: ["platform", "billing", "overview"] as const,
    accounts: (filters: object, cursor?: string) =>
      ["platform", "billing", "accounts", filters, cursor ?? null] as const,
    account: (id: string) => ["platform", "billing", "account", id] as const,
    ledger: (filters: object, cursor?: string) =>
      ["platform", "billing", "ledger", filters, cursor ?? null] as const,
    statements: (filters: object, cursor?: string) =>
      ["platform", "billing", "statements", filters, cursor ?? null] as const,
    statement: (id: string) =>
      ["platform", "billing", "statement", id] as const,
    activity: ["platform", "billing", "activity"] as const,
  },
  platformSupport: {
    all: ["platform", "support"] as const,
    directory: (filters: object, cursor?: string) =>
      ["platform", "support", "directory", filters, cursor ?? null] as const,
    detail: (id: string) => ["platform", "support", "detail", id] as const,
    assignees: ["platform", "support", "assignees"] as const,
  },
  platformAudit: {
    all: ["platform", "audit"] as const,
    directory: (filters: object, cursor?: string) =>
      ["platform", "audit", "directory", filters, cursor ?? null] as const,
    detail: (id: string) => ["platform", "audit", "detail", id] as const,
  },
  platformSettings: {
    all: ["platform", "settings"] as const,
    settings: ["platform", "settings", "configuration"] as const,
    operations: ["platform", "settings", "operations"] as const,
  },
  shopAdminDashboard: {
    all: ["shop-member", "dashboard"] as const,
    overview: ["shop-member", "dashboard", "overview"] as const,
    sales: (from: string, to: string, granularity: string) =>
      ["shop-member", "dashboard", "sales", { from, to, granularity }] as const,
    inventory: (from: string, to: string) =>
      ["shop-member", "dashboard", "inventory", { from, to }] as const,
    orders: ["shop-member", "dashboard", "orders"] as const,
    alerts: ["shop-member", "dashboard", "alerts"] as const,
  },
  shopAdminCatalog: {
    all: ["shop-member", "catalog"] as const,
    products: (filters: object) =>
      ["shop-member", "catalog", "products", filters] as const,
    product: (id: string) => ["shop-member", "catalog", "product", id] as const,
    categories: (filters: object) =>
      ["shop-member", "catalog", "categories", filters] as const,
    entitlements: ["shop-member", "catalog", "entitlements"] as const,
  },
  shopAdminInventory: {
    all: ["shop-member", "inventory"] as const,
    directory: (filters: object, cursor?: string) =>
      [
        "shop-member",
        "inventory",
        "directory",
        filters,
        cursor ?? null,
      ] as const,
    movements: (cursor?: string) =>
      ["shop-member", "inventory", "movements", cursor ?? null] as const,
  },
  shopAdminOrders: {
    all: ["shop-member", "orders"] as const,
    directory: (filters: object, cursor?: string) =>
      ["shop-member", "orders", "directory", filters, cursor ?? null] as const,
    detail: (id: string) => ["shop-member", "orders", "detail", id] as const,
    stats: ["shop-member", "orders", "stats"] as const,
  },
  shopAdminCustomers: {
    all: ["shop-member", "customers"] as const,
    directory: (filters: object, cursor?: string) =>
      [
        "shop-member",
        "customers",
        "directory",
        filters,
        cursor ?? null,
      ] as const,
    detail: (id: string) => ["shop-member", "customers", "detail", id] as const,
    orders: (id: string, cursor?: string) =>
      ["shop-member", "customers", "orders", id, cursor ?? null] as const,
  },
  shopAdminPayments: {
    all: ["shop-member", "payments"] as const,
    transactions: (limit: number) =>
      ["shop-member", "payments", "transactions", limit] as const,
    review: (limit: number) =>
      ["shop-member", "payments", "review", limit] as const,
    evidence: (id: string) =>
      ["shop-member", "payments", "evidence", id] as const,
    exceptions: (limit: number) =>
      ["shop-member", "payments", "exceptions", limit] as const,
  },
  shopAdminShipments: {
    all: ["shop-member", "shipments"] as const,
    directory: (filters: object, cursor?: string) =>
      [
        "shop-member",
        "shipments",
        "directory",
        filters,
        cursor ?? null,
      ] as const,
    detail: (id: string) => ["shop-member", "shipments", "detail", id] as const,
  },
  shopAdminReturns: {
    all: ["shop-member", "returns"] as const,
    directory: (filters: object, cursor?: string) =>
      ["shop-member", "returns", "directory", filters, cursor ?? null] as const,
    detail: (id: string) => ["shop-member", "returns", "detail", id] as const,
    refunds: (id: string) => ["shop-member", "returns", "refunds", id] as const,
    refundHistory: (limit: number) =>
      ["shop-member", "returns", "refund-history", limit] as const,
  },
  shopAdminSettings: {
    all: ["shop-member", "settings"] as const,
    shop: ["shop-member", "settings", "shop"] as const,
    payment: ["shop-member", "settings", "payment"] as const,
    shipping: ["shop-member", "settings", "shipping"] as const,
    returns: ["shop-member", "settings", "returns"] as const,
  },
  shopAdminTeam: {
    all: ["shop-member", "team"] as const,
    directory: (filters: object, cursor?: string) =>
      ["shop-member", "team", "directory", filters, cursor ?? null] as const,
  },
  shopAdminSubscription: {
    all: ["shop-member", "subscription"] as const,
    overview: ["shop-member", "subscription", "overview"] as const,
    entitlements: ["shop-member", "subscription", "entitlements"] as const,
  },
  shopAdminBilling: {
    all: ["shop-member", "billing"] as const,
    overview: ["shop-member", "billing", "overview"] as const,
    ledger: (cursor?: string) =>
      ["shop-member", "billing", "ledger", cursor ?? null] as const,
    invoices: (cursor?: string) =>
      ["shop-member", "billing", "invoices", cursor ?? null] as const,
  },
  shopAdminSupport: {
    all: ["shop-member", "support"] as const,
    directory: (filters: object, cursor?: string) =>
      ["shop-member", "support", "directory", filters, cursor ?? null] as const,
    detail: (id: string) => ["shop-member", "support", "detail", id] as const,
  },
};
