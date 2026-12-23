import { describe, expect, it } from "vitest";

import {
  elapsedMinutes,
  formatElapsed,
  isDelayed,
  NEXT_STAGE,
  ticketStatusSchema,
} from "./schemas";

describe("kitchen rules", () => {
  it("only moves tickets one step forward", () => {
    expect(NEXT_STAGE).toEqual({ pending: "preparing", preparing: "ready", ready: "served" });
    const base = { orderId: "8f2b1c9e-4a5d-4e6f-9a7b-1c2d3e4f5a6b", kotNumber: 12 };
    expect(ticketStatusSchema.safeParse({ ...base, status: "ready" }).success).toBe(true);
    expect(ticketStatusSchema.safeParse({ ...base, status: "pending" }).success).toBe(false);
    expect(ticketStatusSchema.safeParse({ ...base, status: "cancelled" }).success).toBe(false);
    expect(ticketStatusSchema.safeParse({ ...base, kotNumber: 0, status: "ready" }).success).toBe(
      false,
    );
  });

  it("measures elapsed time and flags delays", () => {
    const sent = "2026-12-24T10:00:00Z";
    const at = (min: number) => new Date(sent).getTime() + min * 60_000 + 30_000;
    expect(elapsedMinutes(sent, at(14))).toBe(14);
    expect(elapsedMinutes(sent, new Date(sent).getTime() - 5000)).toBe(0);
    expect(isDelayed("pending", 14)).toBe(false);
    expect(isDelayed("preparing", 15)).toBe(true);
    expect(isDelayed("ready", 90)).toBe(false);
    expect(formatElapsed(7)).toBe("7 min");
    expect(formatElapsed(65)).toBe("1 h 5 min");
    expect(formatElapsed(60 * 26)).toBe("1 d 2 h");
  });
});
