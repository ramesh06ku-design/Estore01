import { Package, RotateCcw, Settings, ShoppingBag, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/navigation/page-header';
import { useAuth } from '@/services/auth/auth-provider';

export function CustomerAccountPage() {
  const { sessions } = useAuth();
  const items=[[Settings,'Profile & addresses','Edit contact details and saved delivery addresses','/account/settings'],[Package,'Orders','View order status and shipment tracking','/account/orders'],[RotateCcw,'Returns','Track return and refund requests','/account/returns'],[ShoppingBag,'Cart','Continue your checkout','/account/cart']] as const;
  return <div className="space-y-8"><PageHeader title={`Hello, ${sessions.customer?.principal.displayName ?? 'customer'}`} description="Manage your shopping activity in this store." breadcrumbs={[{ label: 'Store', href: '/' }, { label: 'Account' }]} /><div className="rounded-[1.5rem] bg-[#D7E4F0] p-5"><div className="flex items-center gap-3"><UserRound className="size-6 text-[#40566D]"/><div><p className="font-black text-[#24394d]">{sessions.customer?.principal.displayName}</p><p className="text-sm text-slate-600">{sessions.customer?.principal.email}</p></div></div></div><div className="grid gap-4 sm:grid-cols-2">{items.map(([Icon,title,copy,to])=><Link key={title} to={to} className="rounded-[1.5rem] border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5"><Icon className="size-6 text-[#40566D]"/><h2 className="mt-4 font-black text-[#24394d]">{title}</h2><p className="mt-1 text-sm text-slate-500">{copy}</p></Link>)}</div></div>;
}
