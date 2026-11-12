import { z } from 'zod';

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(12).max(128);

export const loginSchema = z.object({ email, password }).strict();
export const customerRegistrationSchema = loginSchema.extend({
  displayName: z.string().trim().min(1).max(120),
}).strict();

export const superAdminProvisionSchema = customerRegistrationSchema;

export const refreshTokenSchema = z.object({ refreshToken: z.string().min(32).max(512) }).strict();
export const changePasswordSchema = z.object({ currentPassword: password, newPassword: password }).strict()
  .refine((value) => value.currentPassword !== value.newPassword, { message: 'New password must be different', path: ['newPassword'] });
export const forgotPasswordSchema = z.object({ email }).strict();
export const resetPasswordSchema = z.object({ token: z.string().min(32).max(512), newPassword: password }).strict();
export const verifyEmailSchema = z.object({ token: z.string().min(32).max(512) }).strict();
