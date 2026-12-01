import type { SubscriptionAction, SubscriptionState } from './types';
export interface SubscriptionLifecycleAction { action: SubscriptionAction; label: string; description: string; danger?: boolean; needsPlan?: boolean; needsDate?: boolean }
export function subscriptionActions(state: SubscriptionState): SubscriptionLifecycleAction[] {
  if (state === 'active') return [
    { action: 'schedule_plan_change', label: 'Schedule plan change', description: 'Select a published plan version and effective date. No proration or automatic charge is calculated.', needsPlan: true, needsDate: true },
    { action: 'schedule_cancellation', label: 'Schedule cancellation', description: 'The worker applies cancellation on the explicit effective date. No automated refund is created.', danger: true, needsDate: true },
    { action: 'cancel', label: 'Cancel now', description: 'Ends the subscription immediately and returns the shop entitlement code to free.', danger: true },
    { action: 'expire', label: 'Expire now', description: 'Marks the subscription expired immediately and returns the shop entitlement code to free.', danger: true },
    { action: 'correct', label: 'Record correction', description: 'Increments the revision and records an audited correction without rewriting its pricing snapshot.' },
  ];
  if (state === 'scheduled') return [{ action: 'cancel', label: 'Cancel scheduled subscription', description: 'Cancels the future subscription before activation.', danger: true }, { action: 'correct', label: 'Record correction', description: 'Records an audited revision correction.' }];
  if (state === 'cancel_scheduled') return [{ action: 'schedule_plan_change', label: 'Schedule plan change', description: 'Select a published replacement plan and effective date.', needsPlan: true, needsDate: true }, { action: 'cancel', label: 'Cancel now', description: 'Ends the subscription before its scheduled cancellation date.', danger: true }, { action: 'expire', label: 'Expire now', description: 'Marks the subscription expired immediately.', danger: true }, { action: 'correct', label: 'Record correction', description: 'Records an audited revision correction.' }];
  return [{ action: 'correct', label: 'Record correction', description: 'Records an audited revision correction. It does not reactivate the subscription.' }];
}
