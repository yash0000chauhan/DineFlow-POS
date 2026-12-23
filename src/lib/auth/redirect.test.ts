import { describe, expect, it } from "vitest";

import { DEFAULT_AUTHENTICATED_PATH, safeNextPath } from "@/lib/auth/redirect";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths with query strings", () => {
    expect(safeNextPath("/settings")).toBe("/settings");
    expect(safeNextPath("/orders?status=open")).toBe("/orders?status=open");
  });

  it.each([
    ["absolute URL", "https://evil.example.com/phish"],
    ["protocol-relative URL", "//evil.example.com"],
    ["backslash trick", "/\\evil.example.com"],
    ["javascript scheme", "javascript:alert(1)"],
    ["relative without slash", "dashboard"],
    ["control characters", "/\u0000//evil.example.com"],
  ])("rejects %s", (_label, value) => {
    expect(safeNextPath(value)).toBe(DEFAULT_AUTHENTICATED_PATH);
  });

  it("uses the fallback for empty values", () => {
    expect(safeNextPath(null)).toBe(DEFAULT_AUTHENTICATED_PATH);
    expect(safeNextPath("", "/onboarding")).toBe("/onboarding");
  });
});
