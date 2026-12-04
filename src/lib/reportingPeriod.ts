import { format, startOfMonth, startOfYear, subDays } from "date-fns";

export type ReportingPeriod = "day" | "today" | "7d" | "30d" | "90d" | "month" | "year";

/** Completed operating days by default; today is an explicit opt-in. */
export function reportingRange(period: ReportingPeriod, now = new Date()) {
  const anchor = period === "today" ? now : subDays(now, 1);
  const end = format(anchor, "yyyy-MM-dd");
  if (period === "day" || period === "today") return { start: end, end };
  if (period === "month") return { start: format(startOfMonth(anchor), "yyyy-MM-dd"), end };
  if (period === "year") return { start: format(startOfYear(anchor), "yyyy-MM-dd"), end };
  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  return { start: format(subDays(anchor, days - 1), "yyyy-MM-dd"), end };
}