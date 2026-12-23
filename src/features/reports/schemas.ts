import { z } from "zod";

export const REPORT_PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "custom", label: "Custom" },
] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number]["key"];

export const MAX_RANGE_DAYS = 366;
export const REPORT_PAGE_SIZE = 20;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = z
  .string()
  .regex(ISO_DATE)
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && toIso(fromIso(v)) === v);

export const reportFilterSchema = z.object({
  preset: z.enum(["today", "yesterday", "7d", "30d", "custom"]).catch("30d"),
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ReportFilter = z.infer<typeof reportFilterSchema>;

export const csvQuerySchema = z.object({ from: isoDate, to: isoDate });

function fromIso(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  const date = fromIso(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((fromIso(to).getTime() - fromIso(from).getTime()) / 86_400_000);
}

/** Calendar date (YYYY-MM-DD) of `now` in the restaurant's time zone. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export type ResolvedRange =
  | { ok: true; preset: ReportPreset; from: string; to: string }
  | { ok: false; preset: "custom"; from?: string; to?: string; error: string };

/** Turns the URL filter into an inclusive local date range. */
export function resolveRange(filter: ReportFilter, now: Date, timeZone: string): ResolvedRange {
  const today = localDate(now, timeZone);
  switch (filter.preset) {
    case "today":
      return { ok: true, preset: "today", from: today, to: today };
    case "yesterday": {
      const day = addDays(today, -1);
      return { ok: true, preset: "yesterday", from: day, to: day };
    }
    case "7d":
      return { ok: true, preset: "7d", from: addDays(today, -6), to: today };
    case "30d":
      return { ok: true, preset: "30d", from: addDays(today, -29), to: today };
    case "custom": {
      const { from, to } = filter;
      if (!from || !to)
        return { ok: false, preset: "custom", from, to, error: "Choose a start and end date." };
      if (to < from)
        return {
          ok: false,
          preset: "custom",
          from,
          to,
          error: "The end date is before the start date.",
        };
      if (daysBetween(from, to) >= MAX_RANGE_DAYS) {
        return {
          ok: false,
          preset: "custom",
          from,
          to,
          error: "Choose a range of at most one year.",
        };
      }
      return { ok: true, preset: "custom", from, to };
    }
  }
}

export function reportHref(
  range: { preset: ReportPreset; from?: string; to?: string },
  page = 1,
): string {
  const params = new URLSearchParams();
  if (range.preset !== "30d") params.set("preset", range.preset);
  if (range.preset === "custom") {
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/reports?${query}` : "/reports";
}

export function formatRangeLabel(from: string, to: string): string {
  const format = (v: string) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(fromIso(v));
  return from === to ? format(from) : `${format(from)} – ${format(to)}`;
}
