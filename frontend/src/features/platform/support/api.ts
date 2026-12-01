import type { RequestOptions } from '@/services/api/types';
import type { CursorPage, Identity, Ticket, TicketDetail, TicketFilters, TicketMessage, TicketUpdate } from './types';
type PlatformRequest = <T>(domain: 'platform', path: string, options?: RequestOptions) => Promise<T>;
export function supportQuery(values: Record<string, string | number | undefined>) { const query = new URLSearchParams(); Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== '') query.set(key, String(value)); }); const encoded = query.toString(); return encoded ? `?${encoded}` : ''; }
export const getTickets = (request: PlatformRequest, filters: TicketFilters, cursor?: string) => request<CursorPage<Ticket>>('platform', `/platform/support${supportQuery({ ...filters, cursor })}`);
export const getTicket = (request: PlatformRequest, id: string) => request<TicketDetail>('platform', `/platform/support/${encodeURIComponent(id)}`);
export const getAssignees = (request: PlatformRequest) => request<Identity[]>('platform', '/platform/support/assignees');
export const updateTicket = (request: PlatformRequest, id: string, input: TicketUpdate) => request<Ticket>('platform', `/platform/support/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
export const replyToTicket = (request: PlatformRequest, id: string, message: string) => request<TicketMessage>('platform', `/platform/support/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { message } });
