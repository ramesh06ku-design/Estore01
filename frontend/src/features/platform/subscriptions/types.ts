export type PlanStatus = 'draft' | 'published' | 'retired';
export type BillingInterval = 'none' | 'monthly' | 'annual';
export type SubscriptionState = 'scheduled' | 'active' | 'cancel_scheduled' | 'expired' | 'cancelled';

export interface PlanLimits { publishedProducts: number; imagesPerProduct: number; variantsPerProduct: number }
export interface PlanFeatures { productVideo: boolean; advancedReporting: boolean; premiumThemes: boolean; csvImportExport: boolean }
export interface PlanVersion {
  _id: string; code: string; version: number; name: string; description?: string; status: PlanStatus;
  billingInterval: BillingInterval; pricePaise: number; currency: 'INR'; limits: PlanLimits; features: PlanFeatures;
  publishedAt?: string; retiredAt?: string; createdAt: string; updatedAt: string;
}
export interface PlanDetail { plan: PlanVersion; subscriptionCount: number }
export interface CursorPage<T> { items: T[]; nextCursor: string | null }
export interface PlanFilters { limit: number; search?: string; status?: PlanStatus; code?: string }
export interface PlanWriteInput { code?: string; name: string; description?: string; billingInterval: BillingInterval; pricePaise: number; limits: PlanLimits; features: PlanFeatures }

export interface SubscriptionSnapshot {
  code: string; version: number; name: string; billingInterval: BillingInterval; pricePaise: number; currency: 'INR'; limits: PlanLimits; features: PlanFeatures;
}
export interface ShopSummary { _id: string; name: string; slug: string; status: string; planCode: string }
export interface Subscription {
  _id: string; shopId: string; state: SubscriptionState; planVersionId: string; planSnapshot: SubscriptionSnapshot;
  startsAt: string; renewsAt?: string; endsAt?: string; cancelAt?: string; graceEndsAt?: string; pendingPlanVersionId?: string;
  revision: number; createdAt: string; updatedAt: string; shop?: ShopSummary | null;
}
export interface SubscriptionDetail { subscription: Subscription; shop: ShopSummary | null; pendingPlan: PlanVersion | null }
export interface SubscriptionFilters { limit: number; search?: string; state?: SubscriptionState; planCode?: string; from?: string; to?: string }
export interface AssignSubscriptionInput { shopId: string; planVersionId: string; startsAt: string; renewsAt?: string }
export type SubscriptionAction = 'schedule_plan_change' | 'schedule_cancellation' | 'cancel' | 'expire' | 'correct';
export interface SubscriptionActionInput { action: SubscriptionAction; reason: string; planVersionId?: string; effectiveAt?: string }
