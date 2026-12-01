import { CreditCard, FileClock, Headphones, LayoutDashboard, ReceiptText, Settings, ShieldCheck, Store, UsersRound } from 'lucide-react';
import { AdminShell } from '@/layouts/shared/admin-shell';

export function PlatformLayout() {
  return <AdminShell domain="platform" productLabel="EStore Platform" navItems={[
    { label: 'Overview', to: '/platform', icon: LayoutDashboard },
    { label: 'Shops', to: '/platform/shops', icon: Store },
    { label: 'Subscription plans', to: '/platform/subscription-plans', icon: CreditCard },
    { label: 'Subscriptions', to: '/platform/subscriptions', icon: UsersRound },
    { label: 'Billing', to: '/platform/billing', icon: ReceiptText },
    { label: 'Statements', to: '/platform/invoices', icon: FileClock },
    { label: 'Support', to: '/platform/support', icon: Headphones },
    { label: 'Audit logs', to: '/platform/audit-logs', icon: ShieldCheck },
    { label: 'Platform settings', to: '/platform/settings', icon: Settings },
  ]} loginPath="/platform/login" />;
}
