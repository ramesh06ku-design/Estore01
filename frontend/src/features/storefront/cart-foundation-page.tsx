import { ShoppingBag } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { PageHeader } from '@/components/navigation/page-header';

export function CartFoundationPage() {
  return <div className="space-y-8"><PageHeader title="Shopping cart" description="The cart entry point is reserved; cart operations are outside this foundation milestone." breadcrumbs={[{ label: 'Store', href: '/' }, { label: 'Account', href: '/account' }, { label: 'Cart' }]} /><EmptyState icon={ShoppingBag} title="Cart UI is coming next" description="No mock line items or prices are shown. The future cart screen will use the existing tenant customer cart APIs." /></div>;
}
