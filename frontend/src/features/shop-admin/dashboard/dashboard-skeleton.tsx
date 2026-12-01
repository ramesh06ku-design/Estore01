import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/feedback/skeleton";
export function MerchantDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-24" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-20" />
          </Card>
        ))}
      </div>
      <Skeleton className="h-72" />
      <Skeleton className="h-64" />
    </div>
  );
}
