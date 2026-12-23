import { BookOpen, FolderPlus, Plus, Settings } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { can, type Role } from "@/lib/auth/permissions";

/** Only links to screens that exist and that the role may use. */
export function QuickActions({ role }: { role: Role }) {
  const canManageMenu = can(role, "menu:manage");
  return (
    <div className="flex flex-wrap gap-2" data-testid="quick-actions">
      {canManageMenu ? (
        <>
          <Button asChild className="h-10">
            <Link href="/menu?action=new-item">
              <Plus className="size-4" aria-hidden />
              Add menu item
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/menu?action=new-category">
              <FolderPlus className="size-4" aria-hidden />
              New category
            </Link>
          </Button>
        </>
      ) : (
        <Button asChild variant="outline" className="h-10">
          <Link href="/menu">
            <BookOpen className="size-4" aria-hidden />
            View menu
          </Link>
        </Button>
      )}
      {can(role, "settings:edit") ? (
        <Button asChild variant="outline" className="h-10">
          <Link href="/settings">
            <Settings className="size-4" aria-hidden />
            Settings
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
