import { CircleAlert, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ErrorState({ title = 'Something went wrong', message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return <div role="alert" className="rounded-card border border-rose-200 bg-rose-50 p-6 text-rose-950"><CircleAlert className="size-6" /><h2 className="mt-3 font-semibold">{title}</h2><p className="mt-1 text-sm">{message}</p>{onRetry && <Button type="button" variant="secondary" className="mt-4" onClick={onRetry}><RotateCcw className="size-4" />Try again</Button>}</div>;
}
