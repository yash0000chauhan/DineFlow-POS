import { Store } from "lucide-react";

import { Logo } from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABEL, type Role } from "@/lib/auth/permissions";

import { SidebarNav } from "./sidebar-nav";

export function AppSidebar({
  moduleKeys,
  restaurantName,
  role,
}: {
  moduleKeys: string[];
  restaurantName: string;
  role: Role;
}) {
  return (
    <aside className="bg-sidebar fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r lg:flex print:hidden">
      <div className="flex h-16 items-center border-b px-5">
        <Logo />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <SidebarNav moduleKeys={moduleKeys} />
      </div>
      <div className="border-t p-3">
        <div className="bg-muted/60 flex items-center gap-3 rounded-lg px-3 py-2.5">
          <Store className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{restaurantName}</p>
            <Badge variant="secondary" className="mt-0.5">
              {ROLE_LABEL[role]}
            </Badge>
          </div>
        </div>
      </div>
    </aside>
  );
}
