import type { ReactNode } from 'react';

export function FormField({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return <div><label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">{label}</label>{children}{error ? <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-700">{error}</p> : hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}</div>;
}
