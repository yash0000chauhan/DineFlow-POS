import {
  BarChart3,
  BookOpen,
  Boxes,
  ChefHat,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  type LucideIcon,
  ReceiptText,
  ScrollText,
  Settings,
  ShoppingCart,
  Sparkles,
  UserCog,
  Users,
} from "lucide-react";

import { can, type Permission, type Role } from "@/lib/auth/permissions";

export type ModulePriority = "P0" | "P1" | "P2";
export type ModuleStatus = "planned" | "in_progress" | "done";

export type AppModule = {
  key: string;
  name: string;
  href: string;
  icon: LucideIcon;
  priority: ModulePriority;
  status: ModuleStatus;
  permission: Permission;
  showInNav: boolean;
};

const planned = (
  key: string,
  name: string,
  href: string,
  icon: LucideIcon,
  priority: ModulePriority,
  permission: Permission,
): AppModule => ({
  key,
  name,
  href,
  icon,
  priority,
  status: "planned",
  permission,
  showInNav: true,
});

/**
 * Single source of truth for modules. Navigation only renders entries whose
 * status is "done" so users never reach an unfinished screen.
 */
export const MODULES: readonly AppModule[] = [
  {
    key: "auth",
    name: "Authentication",
    href: "/login",
    icon: Lock,
    priority: "P0",
    status: "done",
    permission: "dashboard:view",
    showInNav: false,
  },
  {
    key: "dashboard",
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    priority: "P0",
    status: "done",
    permission: "dashboard:view",
    showInNav: true,
  },
  { ...planned("pos", "Point of Sale", "/pos", ShoppingCart, "P0", "pos:use"), status: "done" },
  { ...planned("tables", "Tables", "/tables", LayoutGrid, "P0", "tables:view"), status: "done" },
  { ...planned("orders", "Orders", "/orders", ClipboardList, "P0", "orders:view"), status: "done" },
  {
    ...planned("kitchen", "Kitchen Display", "/kitchen", ChefHat, "P0", "kitchen:view"),
    status: "done",
  },
  // Checkout is reached from an order (POS, order details, tables), not from the sidebar.
  {
    ...planned(
      "billing",
      "Billing & Payments",
      "/orders/[id]/checkout",
      CreditCard,
      "P0",
      "billing:manage",
    ),
    status: "done",
    showInNav: false,
  },
  {
    ...planned("invoices", "Invoices", "/invoices", ReceiptText, "P0", "invoices:view"),
    status: "done",
  },
  {
    key: "menu",
    name: "Menu",
    href: "/menu",
    icon: BookOpen,
    priority: "P0",
    status: "done",
    permission: "menu:view",
    showInNav: true,
  },
  { ...planned("reports", "Reports", "/reports", BarChart3, "P0", "reports:view"), status: "done" },
  {
    key: "settings",
    name: "Settings",
    href: "/settings",
    icon: Settings,
    priority: "P0",
    status: "done",
    permission: "settings:view",
    showInNav: true,
  },
  planned("inventory", "Inventory", "/inventory", Boxes, "P1", "inventory:view"),
  planned("customers", "Customers", "/customers", Users, "P1", "customers:view"),
  planned("staff", "Staff", "/staff", UserCog, "P1", "staff:view"),
  planned("audit", "Audit Logs", "/audit-logs", ScrollText, "P1", "audit:view"),
  planned("insights", "AI Insights", "/insights", Sparkles, "P2", "insights:view"),
];

export function navigableModules(): AppModule[] {
  return MODULES.filter((mod) => mod.status === "done");
}

/** Modules a role should see in the sidebar: finished, navigable and permitted. */
export function navigationFor(role: Role): AppModule[] {
  return navigableModules().filter((mod) => mod.showInNav && can(role, mod.permission));
}

export function getModule(key: string): AppModule | undefined {
  return MODULES.find((mod) => mod.key === key);
}
