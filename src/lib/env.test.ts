import { afterEach, describe, expect, it, vi } from "vitest";

import { getPublicEnv, readPublicEnv } from "@/lib/env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readPublicEnv", () => {
  it("reports missing configuration instead of throwing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const result = readPublicEnv();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.length).toBe(2);
  });

  it("accepts a valid configuration", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_0123456789abcdef");
    expect(readPublicEnv().ok).toBe(true);
  });

  it("rejects a malformed URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not-a-url");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_0123456789abcdef");
    expect(readPublicEnv().ok).toBe(false);
  });
});

describe("getPublicEnv", () => {
  it("throws an actionable error when unconfigured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => getPublicEnv()).toThrow(/\.env\.example/);
  });
});
