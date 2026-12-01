import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

type Tone = 'info' | 'error' | 'success';

export function Alert({ tone: requestedTone, variant, title, children }: { tone?: Tone; variant?: Tone; title?: string; children: ReactNode }) {
  const tone = requestedTone ?? variant ?? 'info';
  const styles: Record<Tone, string> = {
    info: 'border-blue-200 bg-blue-50 text-blue-950',
    error: 'border-rose-200 bg-rose-50 text-rose-950',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  };
  const Icon = tone === 'error' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-xl border p-3.5 text-sm', styles[tone])}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{title && <p className="font-semibold">{title}</p>}<div className={title ? 'mt-1' : ''}>{children}</div></div>
    </div>
  );
}
