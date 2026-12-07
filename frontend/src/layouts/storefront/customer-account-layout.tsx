import { LogOut, Package, RotateCcw, ShoppingBag, UserRound } from 'lucide-react';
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
  const navClass=({isActive}:{isActive:boolean})=>`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold ${isActive?'bg-[#40566D] text-white':'text-slate-700 hover:bg-[#D7E4F0]'}`;
  return <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[15rem_1fr]"><aside><div className="rounded-[1.5rem] border border-slate-200 bg-white p-4"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-[#D7E4F0] text-[#40566D]"><UserRound className="size-5" /></span><div className="min-w-0"><p className="truncate text-sm font-semibold">{principal?.displayName}</p><p className="truncate text-xs text-slate-500">{principal?.email}</p></div></div><nav className="mt-5 space-y-1"><NavLink to="/account" end className={navClass}><UserRound className="size-4"/>Overview</NavLink><NavLink to="/account/orders" className={navClass}><Package className="size-4"/>Orders</NavLink><NavLink to="/account/returns" className={navClass}><RotateCcw className="size-4"/>Returns</NavLink><NavLink to="/account/cart" className={navClass}><ShoppingBag className="size-4"/>Cart</NavLink></nav><Button variant="ghost" className="mt-3 w-full justify-start" onClick={() => void signOut()}><LogOut className="size-4" />Sign out</Button></div></aside><main><Outlet /></main></div>;
}
