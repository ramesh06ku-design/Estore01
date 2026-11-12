import { z } from 'zod';

const memberRole = z.enum(['shop_owner', 'shop_admin']);
export const inviteMemberSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  role: memberRole,
}).strict();
export const acceptInvitationSchema = z.object({
  token: z.string().min(32).max(512),
  password: z.string().min(12).max(128),
  displayName: z.string().trim().min(1).max(120),
}).strict();
export const changeMemberRoleSchema = z.object({ role: memberRole }).strict();
export const listMembersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  status: z.enum(['active', 'disabled']).optional(),
});
