import type { HTMLAttributes } from 'react';
import { cx } from '@/lib/cx';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-card border border-slate-200 bg-white shadow-card', className)} {...props} />;
}
