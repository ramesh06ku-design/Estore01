import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cx } from '@/lib/cx';

export function MetricCard({ label, value, detail, icon: Icon, tone = 'blue' }: { label: string; value: string; detail: string; icon: LucideIcon; tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' }) {
  const tones = { blue: 'bg-brand-50 text-brand-700', emerald: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', slate: 'bg-slate-100 text-slate-700' };
  return <Card className="min-w-0 p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-1.5 truncate text-2xl font-bold tracking-tight text-slate-950">{value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p></div><span className={cx('flex size-9 shrink-0 items-center justify-center rounded-lg', tones[tone])}><Icon className="size-4" aria-hidden="true" /></span></div></Card>;
}
