export type TicketStatus = 'open' | 'in_progress' | 'waiting_on_shop' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high';
export type TicketCategory = 'technical' | 'account' | 'billing_question' | 'shipping' | 'other';
export interface Identity { _id: string; displayName: string; emailNormalized?: string; role?: string; status?: string }
export interface Ticket { _id: string; ticketNumber: string; subject: string; category: TicketCategory; priority: TicketPriority; status: TicketStatus; shopId: string; createdBy: string; assignedTo?: string; messageCount: number; lastMessageAt: string; createdAt: string; updatedAt: string; shop?: { _id: string; name: string; slug: string; status: string } | null; requester?: Identity | null; assignee?: Identity | null }
export interface TicketMessage { _id: string; authorId: string; authorRole: 'super_admin' | 'shop_owner' | 'shop_admin'; authorName?: string; body: string; createdAt: string }
export interface TicketDetail { ticket: Ticket; messages: TicketMessage[]; messagesTruncated: boolean }
export interface TicketFilters { search?: string; status?: TicketStatus; priority?: TicketPriority; category?: TicketCategory; shopId?: string; from?: string; to?: string; limit: number }
export interface CursorPage<T> { items: T[]; nextCursor: string | null }
export interface TicketUpdate { status?: TicketStatus; assignedTo?: string | null; note: string }
