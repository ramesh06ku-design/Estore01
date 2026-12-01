import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
export function MerchantMetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "blue",
}: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  tone?: "blue" | "green" | "amber" | "rose";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <Card className="flex min-w-0 items-start justify-between gap-3 p-4 shadow-sm sm:p-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <p className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-950">
          {value}
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
      </div>
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
    </Card>
  );
}
