import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return <div className="rounded-card border border-dashed border-slate-300 bg-white p-8 text-center"><Icon className="mx-auto size-9 text-slate-400" /><h2 className="mt-4 font-semibold text-slate-950">{title}</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">{description}</p>{action && <div className="mt-5">{action}</div>}</div>;
}
