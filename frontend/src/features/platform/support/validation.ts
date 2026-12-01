import { z } from 'zod';
export const replySchema = z.object({ message: z.string().trim().min(2, 'Enter at least 2 characters').max(5000) });
export const ticketActionSchema = z.object({ note: z.string().trim().min(3, 'A reason is required').max(500) });
export type ReplyValues = z.infer<typeof replySchema>;
