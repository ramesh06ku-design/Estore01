import { ErrorState } from '@/components/feedback/error-state';
import { Skeleton } from '@/components/feedback/skeleton';
import { AdminShell } from '@/layouts/shared/admin-shell';
import { useAdminShop } from '@/features/storefront/use-shop';
import { merchantNavigation } from '@/features/shop-admin/shared/navigation';
import { useAuth } from '@/services/auth/auth-provider';

export function ShopAdminLayout() {
  const shop = useAdminShop();
  const { sessions } = useAuth();
  if (shop.isLoading) return <div className="min-h-screen bg-slate-50 p-8"><Skeleton className="h-16 w-full" /><Skeleton className="mt-6 h-64 w-full" /></div>;
  if (shop.isError) return <main className="mx-auto max-w-xl p-8"><ErrorState message={shop.error instanceof Error ? shop.error.message : 'Unable to load this shop'} onRetry={() => void shop.refetch()} /></main>;
  const tenant = shop.data!.shop;
  return <AdminShell domain="shop_member" productLabel={tenant.name} tenantLabel={`${tenant.slug} · ${tenant.status}`} navItems={merchantNavigation(sessions.shop_member?.principal.role)} loginPath="/admin/login" />;
}
