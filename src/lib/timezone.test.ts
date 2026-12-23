import { describe, expect, it } from "vitest";

import { startOfDayInTimeZone } from "@/lib/timezone";

describe("startOfDayInTimeZone", () => {
  it("returns local midnight in Asia/Kolkata as a UTC instant", () => {
    const now = new Date("2026-12-23T20:00:00Z"); // 24 Dec 01:30 IST
    expect(startOfDayInTimeZone(now, "Asia/Kolkata").toISOString()).toBe(
      "2026-12-23T18:30:00.000Z",
    );
  });

  it("goes back whole days", () => {
    const now = new Date("2026-12-23T10:00:00Z"); // 23 Dec 15:30 IST
    expect(startOfDayInTimeZone(now, "Asia/Kolkata", 6).toISOString()).toBe(
      "2026-12-16T18:30:00.000Z",
    );
  });

  it("handles zones behind UTC and DST", () => {
    const now = new Date("2026-07-04T03:00:00Z"); // 3 Jul 23:00 EDT
    expect(startOfDayInTimeZone(now, "America/New_York").toISOString()).toBe(
      "2026-07-03T04:00:00.000Z",
    );
    expect(startOfDayInTimeZone(new Date("2026-12-23T12:00:00Z"), "UTC").toISOString()).toBe(
      "2026-12-23T00:00:00.000Z",
    );
  });
});
