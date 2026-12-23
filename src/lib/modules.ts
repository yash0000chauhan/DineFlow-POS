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

export type ModulePriority = "P0" | "P1" | "P2";
export type ModuleStatus = "planned" | "in_progress" | "done";

export type AppModule = {
  key: string;
  name: string;
  href: string;
  icon: LucideIcon;
  priority: ModulePriority;
  status: ModuleStatus;
};

/**
 * Single source of truth for modules. Navigation must only render entries whose
 * status is "done" so users never reach an unfinished screen.
 */
export const MODULES: readonly AppModule[] = [
  {
    key: "auth",
    name: "Authentication",
    href: "/login",
    icon: Lock,
    priority: "P0",
    status: "planned",
  },
  {
    key: "dashboard",
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    priority: "P0",
    status: "planned",
  },
  {
    key: "pos",
    name: "Point of Sale",
    href: "/pos",
    icon: ShoppingCart,
    priority: "P0",
    status: "planned",
  },
  {
    key: "tables",
    name: "Tables",
    href: "/tables",
    icon: LayoutGrid,
    priority: "P0",
    status: "planned",
  },
  {
    key: "orders",
    name: "Orders",
    href: "/orders",
    icon: ClipboardList,
    priority: "P0",
    status: "planned",
  },
  {
    key: "kitchen",
    name: "Kitchen Display",
    href: "/kitchen",
    icon: ChefHat,
    priority: "P0",
    status: "planned",
  },
  {
    key: "billing",
    name: "Billing & Payments",
    href: "/billing",
    icon: CreditCard,
    priority: "P0",
    status: "planned",
  },
  {
    key: "invoices",
    name: "Invoices",
    href: "/invoices",
    icon: ReceiptText,
    priority: "P0",
    status: "planned",
  },
  { key: "menu", name: "Menu", href: "/menu", icon: BookOpen, priority: "P0", status: "planned" },
  {
    key: "reports",
    name: "Reports",
    href: "/reports",
    icon: BarChart3,
    priority: "P0",
    status: "planned",
  },
  {
    key: "settings",
    name: "Settings",
    href: "/settings",
    icon: Settings,
    priority: "P0",
    status: "planned",
  },
  {
    key: "inventory",
    name: "Inventory",
    href: "/inventory",
    icon: Boxes,
    priority: "P1",
    status: "planned",
  },
  {
    key: "customers",
    name: "Customers",
    href: "/customers",
    icon: Users,
    priority: "P1",
    status: "planned",
  },
  { key: "staff", name: "Staff", href: "/staff", icon: UserCog, priority: "P1", status: "planned" },
  {
    key: "audit",
    name: "Audit Logs",
    href: "/audit-logs",
    icon: ScrollText,
    priority: "P1",
    status: "planned",
  },
  {
    key: "insights",
    name: "AI Insights",
    href: "/insights",
    icon: Sparkles,
    priority: "P2",
    status: "planned",
  },
] as const;

export function navigableModules(): AppModule[] {
  return MODULES.filter((mod) => mod.status === "done");
}
