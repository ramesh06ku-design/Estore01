import { UserRound } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { PageHeader } from '@/components/navigation/page-header';
import { useAuth } from '@/services/auth/auth-provider';

export function CustomerAccountPage() {
  const { sessions } = useAuth();
  return <div className="space-y-8"><PageHeader title={`Hello, ${sessions.customer?.principal.displayName ?? 'customer'}`} description="Your shop-scoped account session is active." breadcrumbs={[{ label: 'Store', href: '/' }, { label: 'Account' }]} /><EmptyState icon={UserRound} title="Customer account foundation" description="Order history, returns and profile workflows will be added against their existing authenticated APIs in later milestones." /></div>;
}
