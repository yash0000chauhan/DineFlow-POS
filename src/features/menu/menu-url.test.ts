import { describe, expect, it } from "vitest";

import { menuHref } from "./menu-url";

const base = { q: "", category: undefined, status: "active", view: "grid" } as const;

describe("menuHref", () => {
  it("omits default values", () => {
    expect(menuHref(base)).toBe("/menu");
  });

  it("keeps active filters and applies patches", () => {
    const filters = { ...base, q: "paneer", view: "list" as const };
    expect(menuHref(filters)).toBe("/menu?q=paneer&view=list");
    expect(menuHref(filters, { status: "archived" })).toBe(
      "/menu?q=paneer&status=archived&view=list",
    );
    expect(menuHref(filters, { q: "" })).toBe("/menu?view=list");
  });

  it("encodes search text", () => {
    expect(menuHref({ ...base, q: "dal & rice" })).toBe("/menu?q=dal+%26+rice");
  });
});
