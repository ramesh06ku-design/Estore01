import { Skeleton } from '@/components/feedback/skeleton';
import { Card } from '@/components/ui/card';

export function DashboardSkeleton() {
  return <div className="space-y-6" aria-label="Loading platform dashboard"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Card key={index} className="p-5"><Skeleton className="h-4 w-28" /><Skeleton className="mt-4 h-8 w-20" /><Skeleton className="mt-3 h-3 w-full" /></Card>)}</div><div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.7fr)]"><Card className="p-5"><Skeleton className="h-5 w-40" /><Skeleton className="mt-5 h-52 w-full" /></Card><Card className="p-5"><Skeleton className="h-5 w-32" />{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="mt-4 h-9 w-full" />)}</Card></div></div>;
}
