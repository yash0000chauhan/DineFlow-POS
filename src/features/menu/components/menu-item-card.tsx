"use client";

import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import type { MenuItem } from "../queries";
import { AvailabilitySwitch } from "./availability-switch";
import { ItemActions } from "./item-actions";
import { MenuImage } from "./menu-image";
import { VegMark } from "./veg-mark";

export function MenuItemCard({
  item,
  categoryName,
  currency,
  canManage,
  priority,
  onEdit,
  onArchive,
}: {
  item: MenuItem;
  categoryName: string;
  currency: string;
  canManage: boolean;
  priority: boolean;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const archived = item.archivedAt !== null;
  return (
    <article
      className={cn(
        "bg-card flex flex-col overflow-hidden rounded-xl border",
        archived && "opacity-70",
      )}
      aria-label={item.name}
      data-testid="menu-item"
    >
      <div className="relative">
        <MenuImage
          src={item.imageUrl}
          alt={item.name}
          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="aspect-[4/3] w-full"
          priority={priority}
        />
        {!item.isAvailable && !archived ? (
          <Badge className="bg-foreground/80 text-background absolute top-2 left-2 border-0">
            Sold out
          </Badge>
        ) : null}
        {archived ? (
          <Badge className="absolute top-2 left-2" variant="secondary">
            Archived
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 font-medium">
              <VegMark isVeg={item.isVeg} />
              <span className="truncate">{item.name}</span>
            </h3>
            <p className="text-muted-foreground text-xs">{categoryName}</p>
          </div>
          {canManage ? <ItemActions item={item} onEdit={onEdit} onArchive={onArchive} /> : null}
        </div>
        {item.description ? (
          <p className="text-muted-foreground line-clamp-2 text-sm">{item.description}</p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-lg font-semibold tabular-nums" data-testid="menu-item-price">
            {formatMoney(item.price, currency)}
          </span>
          {canManage && !archived ? (
            <AvailabilitySwitch id={item.id} name={item.name} isAvailable={item.isAvailable} />
          ) : !archived ? (
            <span
              className={cn(
                "text-xs font-medium",
                item.isAvailable ? "text-success" : "text-muted-foreground",
              )}
            >
              {item.isAvailable ? "Available" : "Sold out"}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
