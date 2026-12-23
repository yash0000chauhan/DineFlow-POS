import { MenuImage } from "@/features/menu/components/menu-image";
import { VegMark } from "@/features/menu/components/veg-mark";
import { formatMoney } from "@/lib/money";

import type { DashboardMetrics } from "../schemas";

export function TopItems({
  items,
  currency,
}: {
  items: DashboardMetrics["top_items"];
  currency: string;
}) {
  const max = Math.max(...items.map((i) => i.quantity), 1);
  return (
    <ol className="space-y-4" data-testid="top-items">
      {items.map((item, index) => (
        <li key={`${item.menu_item_id ?? item.name}`} className="flex items-center gap-3">
          <span className="text-muted-foreground w-4 shrink-0 text-sm font-medium tabular-nums">
            {index + 1}
          </span>
          <MenuImage
            src={item.image_url}
            alt={item.name}
            sizes="48px"
            className="size-12 shrink-0 rounded-lg"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex min-w-0 items-center gap-2">
              {item.is_veg !== null ? <VegMark isVeg={item.is_veg} /> : null}
              <span className="truncate text-sm font-medium">{item.name}</span>
            </p>
            <p className="text-muted-foreground text-xs tabular-nums">
              {item.quantity} sold
              {item.revenue !== null ? ` · ${formatMoney(item.revenue, currency)}` : null}
            </p>
            <div className="bg-muted h-1.5 rounded-full" aria-hidden>
              <div
                className="bg-primary h-full rounded-full"
                style={{ width: `${(item.quantity / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
