import { formatIstDateKey } from './format';

function inclusiveDates(from: string, to: string) {
  const dates: string[] = [];
  const current = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (current <= end && dates.length <= 366) { dates.push(current.toISOString().slice(0, 10)); current.setUTCDate(current.getUTCDate() + 1); }
  return dates;
}

export function normalizeTrendPoints(points: Array<{ periodStart: string; count: number }>, from: string, to: string) {
  const counts = new Map(points.map((point) => [formatIstDateKey(point.periodStart), point.count]));
  return inclusiveDates(from, to).map((date) => ({ date, count: counts.get(date) ?? 0 }));
}
