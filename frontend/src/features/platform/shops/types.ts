export type ShopStatus = 'pending' | 'active' | 'rejected' | 'suspended' | 'deletion_requested' | 'deleting' | 'deleted';

export interface ShopDirectoryFilters {
  search?: string;
  status?: ShopStatus;
  planCode?: string;
  from?: string;
  to?: string;
  limit: number;
}

export interface ShopDirectoryItem {
  _id: string;
  name: string;
  slug: string;
  status: ShopStatus;
  statusReason?: string;
  planCode: string;
  storefrontVisible: boolean;
  maintenanceMode: boolean;
  createdAt: string;
  updatedAt: string;
  administrators: number;
  owners: number;
  primaryOwner?: { displayName: string; email: string };
  customers: number;
  products: number;
}

export interface CursorPage<T> { items: T[]; nextCursor: string | null }

export interface ShopMember {
  _id: string;
  emailNormalized: string;
  displayName: string;
  role: 'shop_owner' | 'shop_admin';
  status: 'active' | 'disabled';
  emailVerifiedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ShopInvitation {
  _id: string;
  emailNormalized: string;
  role: 'shop_owner' | 'shop_admin';
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface ShopDetail {
  shop: Omit<ShopDirectoryItem, 'administrators' | 'owners' | 'primaryOwner' | 'customers' | 'products'> & {
    description?: string;
    contactEmail?: string;
    contactPhone?: string;
    supportEmail?: string;
    supportPhone?: string;
    logoMediaId?: string;
    currency: 'INR';
    timezone: 'Asia/Kolkata';
    statusChangedAt?: string;
  };
  plan: null | {
    code: string;
    name: string;
    monthlyPricePaise: number;
    active: boolean;
    limits: { publishedProducts: number; imagesPerProduct: number; variantsPerProduct: number };
    features: Record<string, boolean>;
  };
  usage: null | { publishedProducts: number };
  administrators: ShopMember[];
  invitations: ShopInvitation[];
  counts: { customers: number; products: number; totalOrders: number; grossOrderValuePaise: number };
  customerPayments: {
    verifiedCustomerCollectionPaise: number;
    successfulCustomerRefundsPaise: number;
    netCustomerCollectionPaise: number;
    verifiedOrderCount: number;
    successfulRefundCount: number;
  };
  alerts: { pendingDirectUpiVerification: number; openPaymentExceptions: number; shipmentExceptions: number; returnsAwaitingReview: number };
}

export interface AuditEvent {
  _id: string;
  actorRole: string;
  actorDomain: string;
  action: string;
  targetType: string;
  targetId?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface CreateShopInput {
  name: string;
  slug: string;
  status: 'pending' | 'active';
  owner: { displayName: string; email: string; password: string };
}

export interface CreatedShop {
  shop: { id: string; name: string; slug: string; status: 'pending' | 'active' };
  owner: { id: string; email: string; displayName: string; role: 'shop_owner' };
}
