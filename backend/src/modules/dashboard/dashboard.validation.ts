import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year!, month! - 1, day!));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month! - 1 && parsed.getUTCDate() === day;
}, { message: 'Invalid calendar date' });
const objectId = z.string().regex(/^[a-f\d]{24}$/i);
function todayIst(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}
function validateRange(value: { from?: string | undefined; to?: string | undefined }, context: z.RefinementCtx): void {
  const to = new Date(`${value.to ?? todayIst()}T00:00:00+05:30`);
  const from = value.from ? new Date(`${value.from}T00:00:00+05:30`) : new Date(to.getTime() - 29 * 86_400_000);
  if (from > to) context.addIssue({ code: 'custom', path: ['from'], message: 'from must not be after to' });
  if (to.getTime() - from.getTime() > 366 * 86_400_000) context.addIssue({ code: 'custom', path: ['to'], message: 'Date range cannot exceed 366 days' });
}

export const dashboardRangeSchema = z.object({
  from: date.optional(), to: date.optional(), granularity: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
}).strict().superRefine(validateRange);

export const dashboardListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
}).strict();

export const dashboardInventorySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20), cursor: objectId.optional(),
  from: date.optional(), to: date.optional(),
}).strict().superRefine(validateRange);

export type DashboardRangeInput = z.infer<typeof dashboardRangeSchema>;
export type DashboardListInput = z.infer<typeof dashboardListSchema>;
export type DashboardInventoryInput = z.infer<typeof dashboardInventorySchema>;
