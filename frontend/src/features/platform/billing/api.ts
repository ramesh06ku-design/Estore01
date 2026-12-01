import type { RequestOptions } from '@/services/api/types';
import type { AccountFilters, Assessment, BillingAccountDetail, BillingAccountRow, BillingPayment, BillingStatement, ConfirmPaymentInput, CursorPage, InvoiceFilters, LedgerEntry, LedgerFilters, PlatformBillingOverview, StatementDetail } from './types';
type PlatformRequest = <T>(domain: 'platform', path: string, options?: RequestOptions) => Promise<T>;
export function billingQuery(values: Record<string, string | number | undefined>) { const params = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)); }); const encoded = params.toString(); return encoded ? `?${encoded}` : ''; }
export const getBillingOverview = (request: PlatformRequest) => request<PlatformBillingOverview>('platform', '/platform/billing/overview');
export const getBillingAccounts = (request: PlatformRequest, filters: AccountFilters, cursor?: string) => request<CursorPage<BillingAccountRow>>('platform', `/platform/billing/accounts${billingQuery({ ...filters, cursor })}`);
export const getBillingAccount = (request: PlatformRequest, shopId: string) => request<BillingAccountDetail>('platform', `/platform/billing/accounts/${encodeURIComponent(shopId)}`);
export const getLedger = (request: PlatformRequest, filters: LedgerFilters, cursor?: string) => request<CursorPage<LedgerEntry>>('platform', `/platform/billing/ledger${billingQuery({ ...filters, cursor })}`);
export const getStatements = (request: PlatformRequest, filters: InvoiceFilters, cursor?: string) => request<CursorPage<BillingStatement>>('platform', `/platform/billing/invoices${billingQuery({ ...filters, cursor })}`);
export const getStatement = (request: PlatformRequest, id: string) => request<StatementDetail>('platform', `/platform/billing/invoices/by-id/${encodeURIComponent(id)}`);
export const getDailyFees = (request: PlatformRequest) => request<CursorPage<Assessment>>('platform', '/platform/billing/assessments/daily-fees?limit=5');
export const getCommissions = (request: PlatformRequest) => request<CursorPage<Assessment>>('platform', '/platform/billing/assessments/commissions?limit=5');
export const getBillingPayments = (request: PlatformRequest) => request<CursorPage<BillingPayment>>('platform', '/platform/billing/payments?limit=5');
export const confirmBillingPayment = (request: PlatformRequest, input: ConfirmPaymentInput) => request<BillingPayment>('platform', '/platform/billing/payments/confirm', { method: 'POST', body: input });
