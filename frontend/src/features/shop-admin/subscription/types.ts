export interface Subscription {
  _id: string;
  state: string;
  startsAt: string;
  renewsAt?: string;
  endsAt?: string;
  planSnapshot: {
    code: string;
    version: number;
    name: string;
    billingInterval: string;
    pricePaise: number;
    limits?: Record<string, number>;
    features?: Record<string, boolean>;
  };
  createdAt: string;
}
export interface Entitlements {
  code: string;
  name: string;
  monthlyPricePaise: number;
  limits: {
    publishedProducts: number;
    imagesPerProduct: number;
    variantsPerProduct: number;
  };
  features: Record<string, boolean>;
}
export interface InventoryQuota {
  publicationQuota: {
    used: number;
    limit: number;
    remaining: number;
    overLimit: boolean;
  };
}
