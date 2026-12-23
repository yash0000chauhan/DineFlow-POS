import { describe, expect, it } from "vitest";

import { can, PERMISSIONS, ROLES, rolesWith } from "@/lib/auth/permissions";

describe("permission matrix", () => {
  it("denies everything without a role", () => {
    for (const permission of PERMISSIONS) {
      expect(can(null, permission)).toBe(false);
      expect(can(undefined, permission)).toBe(false);
    }
  });

  it("gives every role the dashboard", () => {
    for (const role of ROLES) expect(can(role, "dashboard:view")).toBe(true);
  });

  it("restricts settings to owners and managers (mirrors the restaurants RLS policy)", () => {
    expect(rolesWith("settings:edit")).toEqual(["owner", "manager"]);
  });

  it("keeps the kitchen away from billing and settings", () => {
    expect(can("kitchen", "billing:manage")).toBe(false);
    expect(can("kitchen", "invoices:view")).toBe(false);
    expect(can("kitchen", "settings:view")).toBe(false);
    expect(can("kitchen", "kitchen:view")).toBe(true);
  });

  it("lets cashiers bill but not void or change settings", () => {
    expect(can("cashier", "billing:manage")).toBe(true);
    expect(can("cashier", "invoices:void")).toBe(false);
    expect(can("cashier", "settings:edit")).toBe(false);
  });

  it("reserves staff management for owners", () => {
    expect(rolesWith("staff:manage")).toEqual(["owner"]);
  });

  it("only references known roles", () => {
    for (const permission of PERMISSIONS) {
      for (const role of rolesWith(permission)) expect(ROLES).toContain(role);
    }
  });
});
