import type { DashboardRange, Granularity } from "./types";
export type DatePreset = "today" | "7d" | "30d" | "month" | "custom";
export function istDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}
function subtractDays(date: string, days: number): string {
  return istDate(
    new Date(new Date(`${date}T00:00:00+05:30`).getTime() - days * 86_400_000),
  );
}
function granularity(from: string, to: string): Granularity {
  const days =
    Math.round(
      (new Date(`${to}T00:00:00+05:30`).getTime() -
        new Date(`${from}T00:00:00+05:30`).getTime()) /
        86_400_000,
    ) + 1;
  return days > 180 ? "monthly" : days > 60 ? "weekly" : "daily";
}
export function rangeForPreset(
  preset: Exclude<DatePreset, "custom">,
  today = istDate(),
): DashboardRange {
  const from =
    preset === "today"
      ? today
      : preset === "7d"
        ? subtractDays(today, 6)
        : preset === "30d"
          ? subtractDays(today, 29)
          : `${today.slice(0, 8)}01`;
  return { from, to: today, granularity: granularity(from, today) };
}
export function customRange(from: string, to: string): DashboardRange {
  return { from, to, granularity: granularity(from, to) };
}
