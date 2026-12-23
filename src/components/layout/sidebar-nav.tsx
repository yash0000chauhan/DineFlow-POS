"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { getModule } from "@/lib/modules";
import { cn } from "@/lib/utils";

export function SidebarNav({
  moduleKeys,
  onNavigate,
}: {
  moduleKeys: string[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {moduleKeys.map((key) => {
        const mod = getModule(key);
        if (!mod) return null;
        const active = pathname === mod.href || pathname.startsWith(`${mod.href}/`);
        return (
          <Link
            key={mod.key}
            href={mod.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <mod.icon className={cn("size-5", active && "text-primary")} aria-hidden />
            {mod.name}
          </Link>
        );
      })}
    </nav>
  );
}
