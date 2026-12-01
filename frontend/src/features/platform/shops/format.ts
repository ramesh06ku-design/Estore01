import type { ShopStatus } from './types';

export const statusLabels: Record<ShopStatus, string> = {
  pending: 'Pending', active: 'Active', rejected: 'Rejected', suspended: 'Suspended',
  deletion_requested: 'Deletion requested', deleting: 'Deleting', deleted: 'Deleted',
};

export function statusTone(status: ShopStatus) {
  if (status === 'active') return 'bg-emerald-50 text-emerald-700';
  if (status === 'pending') return 'bg-amber-50 text-amber-800';
  if (status === 'suspended' || status === 'rejected' || status === 'deleted') return 'bg-rose-50 text-rose-700';
  return 'bg-slate-100 text-slate-700';
}

export function storefrontUrl(slug: string) { return `http://${slug}.localhost:5173/`; }
export function shopAdminUrl(slug: string) { return `http://${slug}.localhost:5173/admin/login`; }
