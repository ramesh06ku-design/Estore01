import { formatPaise } from "@/features/platform/dashboard/format";
import type { SalesData } from "./types";
function shortDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  }).format(new Date(value));
}
export function SalesChart({ sales }: { sales: SalesData }) {
  const periods = new Map<
    string,
    { gross: number; collected: number; refunds: number }
  >();
  for (const item of sales.orderSeries)
    periods.set(item.periodStart, {
      gross: item.grossOrderValuePaise,
      collected: 0,
      refunds: 0,
    });
  for (const item of sales.paymentSeries) {
    const row = periods.get(item.periodStart) ?? {
      gross: 0,
      collected: 0,
      refunds: 0,
    };
    row.collected = item.amountPaise;
    periods.set(item.periodStart, row);
  }
  for (const item of sales.refundSeries) {
    const row = periods.get(item.periodStart) ?? {
      gross: 0,
      collected: 0,
      refunds: 0,
    };
    row.refunds = item.amountPaise;
    periods.set(item.periodStart, row);
  }
  const points = [...periods.entries()].sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(
    1,
    ...points.flatMap(([, row]) => [row.gross, row.collected, row.refunds]),
  );
  const summary = points.length
    ? points
        .map(
          ([date, row]) =>
            `${shortDate(date)}: gross ${formatPaise(row.gross)}, verified ${formatPaise(row.collected)}, refunds ${formatPaise(row.refunds)}`,
        )
        .join("; ")
    : "No sales activity in this period.";
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-4 text-xs text-slate-600">
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-blue-500" />
          Gross order value
        </span>
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />
          Verified collections
        </span>
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-rose-400" />
          Refunds
        </span>
      </div>
      {points.length ? (
        <div className="overflow-x-auto pb-2">
          <div
            className="grid min-w-[34rem] items-end gap-2 border-b border-slate-200"
            style={{
              gridTemplateColumns: `repeat(${points.length}, minmax(2rem, 1fr))`,
            }}
            role="img"
            aria-label={summary}
          >
            {points.map(([date, row]) => (
              <div key={date} className="flex h-48 flex-col justify-end">
                <div className="flex h-40 items-end justify-center gap-1">
                  <span
                    className="w-2 rounded-t bg-blue-500"
                    style={{
                      height: `${Math.max(2, (row.gross / max) * 100)}%`,
                    }}
                    title={`Gross ${formatPaise(row.gross)}`}
                  />
                  <span
                    className="w-2 rounded-t bg-emerald-500"
                    style={{
                      height: `${Math.max(2, (row.collected / max) * 100)}%`,
                    }}
                    title={`Verified ${formatPaise(row.collected)}`}
                  />
                  <span
                    className="w-2 rounded-t bg-rose-400"
                    style={{
                      height: `${Math.max(2, (row.refunds / max) * 100)}%`,
                    }}
                    title={`Refunds ${formatPaise(row.refunds)}`}
                  />
                </div>
                <span className="mt-2 truncate text-center text-[10px] text-slate-500">
                  {shortDate(date)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
          No sales activity in this period.
        </div>
      )}
      <p className="sr-only">{summary}</p>
    </div>
  );
}
