import { ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Store, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useToast } from '@/components/feedback/toast';
import { cx } from '@/lib/cx';
import { useAuth } from '@/services/auth/auth-provider';
import type { AuthDomain } from '@/services/auth/types';

export interface ShellNavItem { label: string; to?: string; icon: LucideIcon; disabled?: boolean }

function roleLabel(role?: string) {
  if (!role) return 'Administrator';
  return role.split('_').map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`).join(' ');
}

export function AdminShell({ domain, productLabel, tenantLabel, navItems, loginPath }: { domain: AuthDomain; productLabel: string; tenantLabel?: string; navItems: ShellNavItem[]; loginPath: string }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const { sessions, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const principal = sessions[domain]?.principal;

  useEffect(() => {
    if (mobileOpen) mobileCloseRef.current?.focus();
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen]);

  function closeMobileNavigation() {
    setMobileOpen(false);
    mobileTriggerRef.current?.focus();
  }

  async function handleLogout() {
    await logout(domain);
    notify('Signed out successfully');
    void navigate(loginPath, { replace: true });
  }

  function renderSidebar(compact = false) {
    const hideLabels = compact && collapsed;
    return <>
      <div className={cx('flex h-17 items-center border-b border-white/10 px-4', hideLabels ? 'justify-center' : 'gap-3')}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white shadow-sm"><Store className="size-5" aria-hidden="true" /></span>
        {!hideLabels && <div className="min-w-0"><p className="truncate text-sm font-bold text-white">{productLabel}</p><p className="truncate text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">Administration</p></div>}
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-5">
        {!hideLabels && <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</p>}
        <nav className="space-y-1" aria-label="Primary navigation">
          {navItems.map((item) => item.disabled || !item.to
            ? <div key={item.label} className={cx('flex min-h-10 items-center rounded-lg px-3 text-slate-500', hideLabels ? 'justify-center' : 'gap-3')} title={hideLabels ? `${item.label} — coming soon` : undefined} aria-disabled="true"><item.icon className="size-4 shrink-0" aria-hidden="true" />{!hideLabels && <><span className="flex-1 text-sm font-medium">{item.label}</span><span className="text-[9px] font-bold uppercase tracking-wide text-slate-600">Soon</span></>}</div>
            : <NavLink key={item.to} to={item.to} end={item.to === '/platform' || item.to === '/admin'} className={({ isActive }) => cx('flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold transition-colors', hideLabels ? 'justify-center' : 'gap-3', isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/7 hover:text-white')} title={hideLabels ? item.label : undefined} onClick={() => setMobileOpen(false)}><item.icon className="size-4 shrink-0" aria-hidden="true" />{!hideLabels && item.label}</NavLink>)}
        </nav>
      </div>
      <div className="border-t border-white/10 p-3">
        {!hideLabels && <div className="mb-2 rounded-lg bg-white/5 px-3 py-2.5"><div className="flex items-center gap-2"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-xs font-bold text-brand-200">{principal?.displayName?.slice(0, 1).toUpperCase() ?? 'A'}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{principal?.displayName}</p><p className="truncate text-xs text-slate-400">{roleLabel(principal?.role)}</p></div></div></div>}
        <button type="button" className={cx('flex min-h-10 w-full items-center rounded-lg text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white', hideLabels ? 'justify-center px-2' : 'gap-3 px-3')} onClick={() => void handleLogout()} title={hideLabels ? 'Sign out' : undefined}><LogOut className="size-4 shrink-0" aria-hidden="true" />{!hideLabels && 'Sign out'}</button>
      </div>
    </>;
  }

  const accountMenu: ReactNode = <details className="group relative"><summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 transition hover:border-slate-200 hover:bg-slate-50"><span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{principal?.displayName?.slice(0, 1).toUpperCase() ?? 'A'}</span><span className="hidden min-w-0 text-left sm:block"><span className="block max-w-36 truncate text-sm font-semibold text-slate-900">{principal?.displayName}</span><span className="block text-[11px] text-slate-500">{roleLabel(principal?.role)}</span></span><ChevronDown className="hidden size-4 text-slate-400 transition group-open:rotate-180 sm:block" aria-hidden="true" /></summary><div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><div className="border-b border-slate-100 px-2 pb-2 pt-1"><p className="truncate text-sm font-semibold text-slate-900">{principal?.displayName}</p><p className="truncate text-xs text-slate-500">{principal?.email}</p><span className="mt-2 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700">{roleLabel(principal?.role)}</span></div><button type="button" className="mt-1 flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950" onClick={() => void handleLogout()}><LogOut className="size-4" aria-hidden="true" />Sign out</button></div></details>;

  return <div className="min-h-screen bg-slate-50">
    <aside className={cx('fixed inset-y-0 left-0 z-40 hidden flex-col bg-[#0c1628] shadow-xl transition-[width] duration-200 lg:flex', collapsed ? 'w-20' : 'w-64')}>{renderSidebar(true)}<button type="button" className="absolute -right-3 top-20 flex size-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:text-brand-700" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen className="size-3.5" /> : <PanelLeftClose className="size-3.5" />}</button></aside>
    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button type="button" className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]" aria-label="Close navigation" onClick={closeMobileNavigation} /><aside className="relative flex h-full w-[min(19rem,88vw)] flex-col bg-[#0c1628] shadow-2xl" role="dialog" aria-modal="true" aria-label="Primary navigation">{renderSidebar()}<button ref={mobileCloseRef} type="button" onClick={closeMobileNavigation} className="absolute right-3 top-3 flex size-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close navigation"><X className="size-5" /></button></aside></div>}
    <div className={cx('transition-[padding] duration-200', collapsed ? 'lg:pl-20' : 'lg:pl-64')}>
      <header className="sticky top-0 z-30 flex h-17 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6"><div className="flex min-w-0 items-center gap-3"><button ref={mobileTriggerRef} type="button" className="flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen}><Menu className="size-5" /></button><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{tenantLabel ?? 'Platform operations'}</p><p className="hidden text-xs text-slate-500 sm:block">Secure administrative workspace</p></div></div>{accountMenu}</header>
      <main className="mx-auto w-full max-w-[96rem] p-4 sm:p-6 lg:p-8"><Outlet /></main>
    </div>
  </div>;
}
