import type { ShopStatus } from './types';

export interface ShopLifecycleAction {
  target: 'active' | 'suspended';
  title: string;
  description: string;
  label: string;
  danger?: boolean;
  reasonRequired?: boolean;
}

export function shopLifecycleActions(status: ShopStatus): ShopLifecycleAction[] {
  if (status === 'pending') return [{ target: 'active', title: 'Approve this shop?', description: 'The storefront and normal tenant operations will become available immediately.', label: 'Approve shop' }];
  if (status === 'active') return [{ target: 'suspended', title: 'Suspend this shop?', description: 'New public shopping activity will be blocked while existing obligations and administrative resolution remain available.', label: 'Suspend shop', danger: true, reasonRequired: true }];
  if (status === 'suspended') return [{ target: 'active', title: 'Reactivate this shop?', description: 'Public storefront and ordering operations will become available again. Existing sessions are not impersonated or replaced.', label: 'Reactivate shop' }];
  return [];
}
