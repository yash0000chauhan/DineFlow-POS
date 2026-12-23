"use client";

import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { MenuItem } from "../queries";

export function ItemActions({
  item,
  onEdit,
  onArchive,
}: {
  item: MenuItem;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const archived = item.archivedAt !== null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={`Actions for ${item.name}`}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!archived ? (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil className="size-4" aria-hidden />
            Edit item
          </DropdownMenuItem>
        ) : null}
        {!archived ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem onSelect={onArchive} variant={archived ? "default" : "destructive"}>
          {archived ? (
            <ArchiveRestore className="size-4" aria-hidden />
          ) : (
            <Archive className="size-4" aria-hidden />
          )}
          {archived ? "Restore item" : "Archive item"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
