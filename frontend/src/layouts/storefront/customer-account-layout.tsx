import { LogOut, UserRound } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/services/auth/auth-provider';

export function CustomerAccountLayout() {
  const { sessions, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const principal = sessions.customer?.principal;
  async function signOut() { await logout('customer'); notify('Signed out successfully'); void navigate('/', { replace: true }); }
  return <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[15rem_1fr]"><aside><div className="rounded-card border border-slate-200 bg-slate-50 p-4"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-brand-100 text-brand-800"><UserRound className="size-5" /></span><div className="min-w-0"><p className="truncate text-sm font-semibold">{principal?.displayName}</p><p className="truncate text-xs text-slate-500">{principal?.email}</p></div></div><nav className="mt-5"><NavLink to="/account" end className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-white">Account overview</NavLink></nav><Button variant="ghost" className="mt-3 w-full justify-start" onClick={() => void signOut()}><LogOut className="size-4" />Sign out</Button></div></aside><main><Outlet /></main></div>;
}
