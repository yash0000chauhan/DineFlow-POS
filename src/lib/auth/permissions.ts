import type { Database } from "@/types/database";

export type Role = Database["public"]["Enums"]["member_role"];

export const ROLES: readonly Role[] = ["owner", "manager", "cashier", "waiter", "kitchen"];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  waiter: "Waiter",
  kitchen: "Kitchen",
};

/**
 * Application-level permission matrix. It decides what the UI shows and what
 * Server Actions accept; RLS policies in supabase/migrations enforce the same
 * rules in the database and must be kept in sync with this table.
 */
const MATRIX = {
  "dashboard:view": ["owner", "manager", "cashier", "waiter", "kitchen"],
  "settings:view": ["owner", "manager"],
  "settings:edit": ["owner", "manager"],
  "menu:view": ["owner", "manager", "cashier", "waiter", "kitchen"],
  "menu:manage": ["owner", "manager"],
  "tables:view": ["owner", "manager", "cashier", "waiter"],
  "tables:manage": ["owner", "manager"],
  "pos:use": ["owner", "manager", "cashier", "waiter"],
  "orders:view": ["owner", "manager", "cashier", "waiter", "kitchen"],
  "orders:amounts": ["owner", "manager", "cashier", "waiter"],
  "orders:void_sent": ["owner", "manager"],
  "kitchen:view": ["owner", "manager", "kitchen"],
  "billing:manage": ["owner", "manager", "cashier"],
  "invoices:view": ["owner", "manager", "cashier"],
  "invoices:void": ["owner", "manager"],
  "reports:view": ["owner", "manager"],
  "inventory:view": ["owner", "manager", "kitchen"],
  "inventory:manage": ["owner", "manager"],
  "customers:view": ["owner", "manager", "cashier", "waiter"],
  "staff:view": ["owner", "manager"],
  "staff:manage": ["owner"],
  "audit:view": ["owner", "manager"],
  "insights:view": ["owner", "manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof MATRIX;

export const PERMISSIONS = Object.keys(MATRIX) as Permission[];

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (MATRIX[permission] as readonly Role[]).includes(role);
}

export function rolesWith(permission: Permission): readonly Role[] {
  return MATRIX[permission];
}
