import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spinner } from '@/components/feedback/spinner';
import { currentTenant } from '@/app/config/tenant';
import { useAuth } from '@/services/auth/auth-provider';
import type { AuthDomain, AuthRole } from '@/services/auth/types';

export function HostGuard({ mode }: { mode: 'platform' | 'tenant' }) {
  const tenant = currentTenant();
  const allowed = mode === 'platform' ? tenant.isPlatformHost : Boolean(tenant.slug);
  return allowed ? <Outlet /> : <Navigate to="/access-denied" replace />;
}

export function ProtectedRoute({ domain, roles, loginPath }: { domain: AuthDomain; roles: AuthRole[]; loginPath: string }) {
  const { sessions, restoring } = useAuth();
  const location = useLocation();
  if (restoring) return <main className="flex min-h-screen items-center justify-center"><Spinner label="Restoring your session" /></main>;
  const session = sessions[domain];
  if (!session) return <Navigate to={loginPath} replace state={{ from: location.pathname }} />;
  if (!roles.includes(session.principal.role)) return <Navigate to="/access-denied" replace />;
  return <Outlet />;
}

export function RootDispatcher() {
  return currentTenant().isPlatformHost ? <Navigate to="/platform/login" replace /> : <Outlet />;
}
