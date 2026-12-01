import type { RequestOptions } from '@/services/api/types';
import type { AssignSubscriptionInput, CursorPage, PlanDetail, PlanFilters, PlanVersion, PlanWriteInput, Subscription, SubscriptionActionInput, SubscriptionDetail, SubscriptionFilters } from './types';
type PlatformRequest = <T>(domain: 'platform', path: string, options?: RequestOptions) => Promise<T>;
function query(values: Record<string, string | number | undefined>) { const params = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)); }); const result = params.toString(); return result ? `?${result}` : ''; }
export const getPlans = (request: PlatformRequest, filters: PlanFilters, cursor?: string) => request<CursorPage<PlanVersion>>('platform', `/platform/billing/plans${query({ ...filters, cursor })}`);
export const getPlan = (request: PlatformRequest, id: string) => request<PlanDetail>('platform', `/platform/billing/plans/${encodeURIComponent(id)}`);
export const createPlan = (request: PlatformRequest, input: PlanWriteInput) => request<PlanVersion>('platform', '/platform/billing/plans', { method: 'POST', body: input });
export const updatePlan = (request: PlatformRequest, id: string, input: PlanWriteInput) => request<PlanVersion>('platform', `/platform/billing/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const publishPlan = (request: PlatformRequest, id: string) => request<PlanVersion>('platform', `/platform/billing/plans/${encodeURIComponent(id)}/publish`, { method: 'POST' });
export const retirePlan = (request: PlatformRequest, id: string) => request<PlanVersion>('platform', `/platform/billing/plans/${encodeURIComponent(id)}/retire`, { method: 'POST' });
export const getSubscriptions = (request: PlatformRequest, filters: SubscriptionFilters, cursor?: string) => request<CursorPage<Subscription>>('platform', `/platform/billing/subscriptions${query({ ...filters, cursor })}`);
export const getSubscription = (request: PlatformRequest, id: string) => request<SubscriptionDetail>('platform', `/platform/billing/subscriptions/by-id/${encodeURIComponent(id)}`);
export const assignSubscription = (request: PlatformRequest, input: AssignSubscriptionInput) => request<Subscription>('platform', '/platform/billing/subscriptions', { method: 'POST', body: input });
export const actOnSubscription = (request: PlatformRequest, id: string, input: SubscriptionActionInput) => request<Subscription>('platform', `/platform/billing/subscriptions/${encodeURIComponent(id)}/actions`, { method: 'POST', body: input });
