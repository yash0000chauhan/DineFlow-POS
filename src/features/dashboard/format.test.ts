import { describe, expect, it } from "vitest";

import { formatBucket, percent } from "./format";
import { dashboardRangeSchema } from "./schemas";

describe("formatBucket", () => {
  it("formats hourly buckets in 12-hour time", () => {
    expect(formatBucket("2026-12-23T00:00", "hour")).toBe("12 am");
    expect(formatBucket("2026-12-23T13:00", "hour")).toBe("1 pm");
    expect(formatBucket("2026-12-23T12:00", "hour")).toBe("12 pm");
  });

  it("formats daily buckets as day and month", () => {
    expect(formatBucket("2026-12-23", "day")).toBe("23 Dec");
  });
});

describe("percent", () => {
  it("rounds and guards against division by zero", () => {
    expect(percent(4, 16)).toBe(25);
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });
});

describe("dashboardRangeSchema", () => {
  it("accepts known ranges and falls back to today", () => {
    expect(dashboardRangeSchema.parse("7d")).toBe("7d");
    expect(dashboardRangeSchema.parse("1y")).toBe("today");
    expect(dashboardRangeSchema.parse(undefined)).toBe("today");
  });
});
