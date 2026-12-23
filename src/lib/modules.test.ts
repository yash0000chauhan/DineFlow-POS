import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/auth/permissions";
import { MODULES, navigableModules, navigationFor } from "@/lib/modules";

describe("module registry", () => {
  it("has unique keys and routes", () => {
    expect(new Set(MODULES.map((m) => m.key)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.href)).size).toBe(MODULES.length);
  });

  it("only exposes finished modules to navigation", () => {
    for (const mod of navigableModules()) expect(mod.status).toBe("done");
    for (const role of ROLES) {
      for (const mod of navigationFor(role)) {
        expect(mod.status).toBe("done");
        expect(mod.showInNav).toBe(true);
      }
    }
  });

  it("gives each role only the finished modules it may use", () => {
    const keysFor = (role: (typeof ROLES)[number]) => navigationFor(role).map((m) => m.key);
    const managers = [
      "dashboard",
      "pos",
      "tables",
      "orders",
      "kitchen",
      "invoices",
      "menu",
      "reports",
      "settings",
    ];
    expect(keysFor("owner")).toEqual(managers);
    expect(keysFor("manager")).toEqual(managers);
    expect(keysFor("cashier")).toEqual([
      "dashboard",
      "pos",
      "tables",
      "orders",
      "invoices",
      "menu",
    ]);
    expect(keysFor("waiter")).toEqual(["dashboard", "pos", "tables", "orders", "menu"]);
    expect(keysFor("kitchen")).toEqual(["dashboard", "orders", "kitchen", "menu"]);
  });
});
