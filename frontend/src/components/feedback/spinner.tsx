import { LoaderCircle } from 'lucide-react';

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="flex items-center gap-2 text-sm text-slate-600" role="status"><LoaderCircle className="size-4 animate-spin" /><span>{label}</span></div>;
}
