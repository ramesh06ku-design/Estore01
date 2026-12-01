import { formatCount, formatShortIstDate } from './format';
import { normalizeTrendPoints } from './trend-data';

export function TrendChart({ points, from, to }: { points: Array<{ periodStart: string; count: number }>; from: string; to: string }) {
  const normalized = normalizeTrendPoints(points, from, to);
  if (normalized.length === 0) return <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-sm text-slate-500">No shop registration range is available.</div>;
  const max = Math.max(...normalized.map((point) => point.count), 1);
  const nonZero = normalized.filter((point) => point.count > 0);
  const chartWidth = Math.max(280, normalized.length * 18);
  return <div className="min-h-48" role="img" aria-label={nonZero.length ? `Shop registrations by day: ${nonZero.map((point) => `${point.date} ${point.count}`).join(', ')}. Omitted API dates are zero.` : 'No shop registrations in this period. Omitted API dates are zero.'}>
    <div className="overflow-x-auto pb-1"><div className="mx-auto" style={{ width: `${chartWidth}px`, maxWidth: normalized.length <= 14 ? '100%' : undefined }}><div className="grid h-40 items-end gap-1 border-b border-slate-200 px-1" style={{ gridTemplateColumns: `repeat(${normalized.length}, minmax(6px, 28px))`, justifyContent: 'center' }}>{normalized.map((point) => <div key={point.date} className="group relative flex h-full items-end justify-center" title={`${formatShortIstDate(`${point.date}T00:00:00.000Z`)}: ${formatCount(point.count)}`}><div className={`w-full max-w-7 rounded-t ${point.count ? 'bg-brand-500 group-hover:bg-brand-600' : 'h-px bg-slate-200'}`} style={point.count ? { height: `${Math.max((point.count / max) * 100, 8)}%` } : undefined}><span className="sr-only">{point.date}: {formatCount(point.count)}</span></div><span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded bg-slate-950 px-2 py-1 text-[10px] text-white group-hover:block">{formatCount(point.count)} on {formatShortIstDate(`${point.date}T00:00:00.000Z`)}</span></div>)}</div><div className={`mt-2 text-[10px] font-medium text-slate-500 ${normalized.length === 1 ? 'text-center' : 'flex justify-between'}`}><span>{formatShortIstDate(`${normalized[0]!.date}T00:00:00.000Z`)}</span>{normalized.length > 1 && <><span>{formatShortIstDate(`${normalized[Math.floor((normalized.length - 1) / 2)]!.date}T00:00:00.000Z`)}</span><span>{formatShortIstDate(`${normalized.at(-1)!.date}T00:00:00.000Z`)}</span></>}</div></div></div>
    {nonZero.length === 0 && <p className="mt-3 text-center text-sm text-slate-500">No shop registrations in this period.</p>}
  </div>;
}
