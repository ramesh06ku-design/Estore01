import type { HTMLAttributes } from 'react';
import { cx } from '@/lib/cx';

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800', className)} {...props} />;
}
