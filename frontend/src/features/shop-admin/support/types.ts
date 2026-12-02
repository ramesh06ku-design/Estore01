export type TicketStatus =
  "open" | "in_progress" | "waiting_on_shop" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high";
export type TicketCategory =
  "technical" | "account" | "billing_question" | "shipping" | "other";
export interface Ticket {
  _id: string;
  ticketNumber: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
}
export interface TicketMessage {
  _id: string;
  authorRole: string;
  authorName?: string;
  body: string;
  createdAt: string;
}
export interface TicketDetail {
  ticket: Ticket;
  messages: TicketMessage[];
  messagesTruncated: boolean;
}
export interface TicketPage {
  items: Ticket[];
  nextCursor: string | null;
}
export interface TicketFilters {
  limit: number;
  search?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
}
