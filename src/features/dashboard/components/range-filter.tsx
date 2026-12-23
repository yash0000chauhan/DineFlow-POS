import Link from "next/link";

import { cn } from "@/lib/utils";

import { DASHBOARD_RANGES, type DashboardRange } from "../schemas";

export function RangeFilter({ active }: { active: DashboardRange }) {
  return (
    <nav
      aria-label="Date range"
      className="bg-card inline-flex w-full rounded-lg border p-1 sm:w-auto"
    >
      {DASHBOARD_RANGES.map((range) => {
        const isActive = range.key === active;
        return (
          <Link
            key={range.key}
            href={range.key === "today" ? "/dashboard" : `/dashboard?range=${range.key}`}
            aria-current={isActive ? "page" : undefined}
            scroll={false}
            className={cn(
              "flex h-8 flex-1 items-center justify-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors sm:flex-none",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {range.label}
          </Link>
        );
      })}
    </nav>
  );
}
