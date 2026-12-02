export interface ShopSettings {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  logoMediaId?: string;
  bannerMediaId?: string;
  contactEmail?: string;
  contactPhone?: string;
  supportEmail?: string;
  supportPhone?: string;
  businessAddress?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: "IN";
  };
  storefrontVisible?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  policies?: {
    privacy?: string;
    terms?: string;
    shipping?: string;
    returns?: string;
  };
  checkoutPreferences?: {
    orderNotesEnabled?: boolean;
    customerSupportMessage?: string;
  };
  currency: "INR";
  timezone: "Asia/Kolkata";
  updatedAt?: string;
}
export interface ShopSettingsResponse {
  shop: ShopSettings;
  media: {
    logo?: { _id: string; deliveryUrl?: string } | null;
    banner?: { _id: string; deliveryUrl?: string } | null;
  };
}
export interface PaymentSettings {
  directUpiEnabled: boolean;
  directUpiId?: string;
  directUpiPayeeName?: string;
  cashfreeUpiEnabled: boolean;
  razorpayEnabled: boolean;
}
export interface ShippingSettings {
  shippingEnabled: boolean;
  defaultShippingChargePaise: number;
  freeShippingThresholdPaise?: number;
  minimumOrderValuePaise?: number;
  supportedPincodes: string[];
  excludedPincodes: string[];
  defaultDeliveryEstimate?: { minDays: number; maxDays: number };
  storePickup: {
    enabled: boolean;
    chargePaise: number;
    estimatedReadyDays?: number;
  };
}
export interface ReturnSettings {
  enabled: boolean;
  returnWindowDays: number;
  requireApproval: boolean;
  gatewayRefundsEnabled: boolean;
  reversePickupEnabled: boolean;
  policyText?: string;
}
