import { describe, expect, it } from "vitest";

import { greetingFor } from "@/lib/greeting";

describe("greetingFor", () => {
  it("uses the restaurant time zone, not UTC", () => {
    const instant = new Date("2026-12-23T07:00:00Z");
    expect(greetingFor(instant, "UTC")).toBe("Good morning");
    expect(greetingFor(instant, "Asia/Kolkata")).toBe("Good afternoon");
    expect(greetingFor(new Date("2026-12-23T01:00:00Z"), "Asia/Kolkata")).toBe("Good morning");
    expect(greetingFor(new Date("2026-12-23T14:00:00Z"), "Asia/Kolkata")).toBe("Good evening");
  });

  it("falls back to UTC for an unknown time zone", () => {
    expect(greetingFor(new Date("2026-12-23T08:00:00Z"), "Not/AZone")).toBe("Good morning");
  });
});
