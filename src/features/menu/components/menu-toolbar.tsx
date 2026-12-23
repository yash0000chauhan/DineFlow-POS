"use client";

import { LayoutGrid, List, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import { menuHref } from "../menu-url";
import type { MenuCategory } from "../queries";
import type { MenuFilters, MenuStatus } from "../schemas";

const STATUS_LABEL: Record<MenuStatus, string> = {
  active: "All active items",
  available: "Available",
  unavailable: "Sold out",
  archived: "Archived",
};

export function MenuToolbar({
  filters,
  categories,
  totalActiveItems,
}: {
  filters: MenuFilters;
  categories: MenuCategory[];
  totalActiveItems: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q);

  useEffect(() => {
    if (query.trim() === filters.q) return;
    const timer = setTimeout(() => {
      startTransition(() =>
        router.replace(menuHref(filters, { q: query.trim() }), { scroll: false }),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [query, filters, router]);

  const navigate = (patch: Partial<MenuFilters>) =>
    startTransition(() => router.replace(menuHref(filters, patch), { scroll: false }));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes…"
            aria-label="Search menu"
            className="h-10 pr-9 pl-9"
            maxLength={80}
          />
          {pending ? (
            <Loader2
              className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin"
              aria-label="Loading"
            />
          ) : query ? (
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Select
            value={filters.status}
            onValueChange={(value) => navigate({ status: value as MenuStatus })}
          >
            <SelectTrigger className="h-10 flex-1 sm:w-44" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABEL) as MenuStatus[]).map((status) => (
                <SelectItem key={status} value={status}>
                  {STATUS_LABEL[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToggleGroup
            type="single"
            variant="outline"
            value={filters.view}
            onValueChange={(value) => value && navigate({ view: value as MenuFilters["view"] })}
            aria-label="Layout"
          >
            <ToggleGroupItem value="grid" aria-label="Grid view" className="h-10 w-10">
              <LayoutGrid className="size-4" aria-hidden />
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view" className="h-10 w-10">
              <List className="size-4" aria-hidden />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <nav aria-label="Categories" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <CategoryChip href={menuHref(filters, { category: undefined })} active={!filters.category}>
          All <span className="text-xs opacity-70">{totalActiveItems}</span>
        </CategoryChip>
        {categories.map((category) => (
          <CategoryChip
            key={category.id}
            href={menuHref(filters, { category: category.id })}
            active={filters.category === category.id}
            muted={!category.isActive}
          >
            {category.name} <span className="text-xs opacity-70">{category.itemCount}</span>
          </CategoryChip>
        ))}
      </nav>
    </div>
  );
}

function CategoryChip({
  href,
  active,
  muted = false,
  children,
}: {
  href: string;
  active: boolean;
  muted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      asChild
      variant={active ? "default" : "outline"}
      className={cn(
        "h-9 shrink-0 rounded-full",
        muted && !active && "text-muted-foreground border-dashed",
      )}
    >
      <Link href={href} scroll={false} aria-current={active ? "page" : undefined}>
        {children}
      </Link>
    </Button>
  );
}
