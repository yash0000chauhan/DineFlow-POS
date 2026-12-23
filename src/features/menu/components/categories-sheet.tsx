"use client";

import { Archive, ArchiveRestore, FolderPlus, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import type { MenuCategory } from "../queries";

export function CategoriesSheet({
  open,
  onOpenChange,
  categories,
  onCreate,
  onEdit,
  onToggleArchive,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: MenuCategory[];
  onCreate: () => void;
  onEdit: (category: MenuCategory) => void;
  onToggleArchive: (category: MenuCategory) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Categories</SheetTitle>
          <SheetDescription>
            Archived categories are hidden from ordering. Nothing is deleted.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-6">
          <Button className="w-full" onClick={onCreate}>
            <FolderPlus className="size-4" aria-hidden />
            New category
          </Button>
          <ul className="divide-y rounded-xl border" data-testid="category-list">
            {categories.map((category) => (
              <li key={category.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="truncate">{category.name}</span>
                    {!category.isActive ? <Badge variant="secondary">Archived</Badge> : null}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {category.itemCount} {category.itemCount === 1 ? "item" : "items"} · order{" "}
                    {category.sortOrder}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label={`Edit ${category.name}`}
                  onClick={() => onEdit(category)}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label={`${category.isActive ? "Archive" : "Restore"} ${category.name}`}
                  onClick={() => onToggleArchive(category)}
                >
                  {category.isActive ? (
                    <Archive className="size-4" aria-hidden />
                  ) : (
                    <ArchiveRestore className="size-4" aria-hidden />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
