import { describe, expect, it } from "vitest";

import { MODULES, navigableModules } from "@/lib/modules";

describe("module registry", () => {
  it("has unique keys and routes", () => {
    expect(new Set(MODULES.map((m) => m.key)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.href)).size).toBe(MODULES.length);
  });

  it("only exposes finished modules to navigation", () => {
    for (const mod of navigableModules()) {
      expect(mod.status).toBe("done");
    }
  });
});
