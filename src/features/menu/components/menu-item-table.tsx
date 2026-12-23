"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/money";

import type { MenuItem } from "../queries";
import { AvailabilitySwitch } from "./availability-switch";
import { ItemActions } from "./item-actions";
import { MenuImage } from "./menu-image";
import { VegMark } from "./veg-mark";

export function MenuItemTable({
  items,
  categoryNames,
  currency,
  canManage,
  onEdit,
  onArchive,
}: {
  items: MenuItem[];
  categoryNames: Map<string, string>;
  currency: string;
  canManage: boolean;
  onEdit: (item: MenuItem) => void;
  onArchive: (item: MenuItem) => void;
}) {
  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className="hidden md:table-cell">Category</TableHead>
            <TableHead className="hidden lg:table-cell">SKU</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead>Status</TableHead>
            {canManage ? (
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const archived = item.archivedAt !== null;
            return (
              <TableRow key={item.id} data-testid="menu-item" aria-label={item.name}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <MenuImage
                      src={item.imageUrl}
                      alt={item.name}
                      sizes="48px"
                      className="size-12 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        <VegMark isVeg={item.isVeg} />
                        <span className="truncate">{item.name}</span>
                      </p>
                      <p className="text-muted-foreground truncate text-xs md:hidden">
                        {categoryNames.get(item.categoryId)}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {categoryNames.get(item.categoryId)}
                </TableCell>
                <TableCell className="hidden font-mono text-xs lg:table-cell">
                  {item.sku ?? "—"}
                </TableCell>
                <TableCell
                  className="text-right font-medium tabular-nums"
                  data-testid="menu-item-price"
                >
                  {formatMoney(item.price, currency)}
                </TableCell>
                <TableCell>
                  {archived ? (
                    <span className="text-muted-foreground text-xs">Archived</span>
                  ) : canManage ? (
                    <AvailabilitySwitch
                      id={item.id}
                      name={item.name}
                      isAvailable={item.isAvailable}
                    />
                  ) : (
                    <span className="text-xs">{item.isAvailable ? "Available" : "Sold out"}</span>
                  )}
                </TableCell>
                {canManage ? (
                  <TableCell>
                    <ItemActions
                      item={item}
                      onEdit={() => onEdit(item)}
                      onArchive={() => onArchive(item)}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
