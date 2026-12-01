import { Skeleton } from '@/components/feedback/skeleton';
import { Card } from '@/components/ui/card';

export function ShopDirectorySkeleton() {
  return <Card className="overflow-hidden"><div className="space-y-1 p-4 sm:p-5">{Array.from({ length: 6 }, (_, index) => <div key={index} className="grid gap-3 border-b border-slate-100 py-4 sm:grid-cols-[2fr_1fr_1fr]"><Skeleton className="h-10" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>)}</div></Card>;
}
