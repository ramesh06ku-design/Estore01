import type { TicketStatus } from './types';
export const ticketTransitions: Record<TicketStatus, TicketStatus[]> = { open: ['in_progress', 'closed'], in_progress: ['waiting_on_shop', 'resolved', 'closed'], waiting_on_shop: ['in_progress', 'resolved', 'closed'], resolved: ['in_progress', 'closed'], closed: [] };
