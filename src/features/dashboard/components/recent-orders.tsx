import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from "../format";
import type { DashboardMetrics, OrderStatus } from "../schemas";

const STATUS_STYLE: Record<OrderStatus, string> = {
  open: "bg-accent text-accent-foreground",
  billed: "bg-warning/15 text-warning",
  paid: "bg-success/15 text-success",
  cancelled: "bg-destructive/10 text-destructive",
};

function timeLabel(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function RecentOrders({
  orders,
  currency,
  timeZone,
}: {
  orders: DashboardMetrics["recent_orders"];
  currency: string;
  timeZone: string;
}) {
  return (
    <ul className="divide-y" data-testid="recent-orders">
      {orders.map((order) => (
        <li
          key={order.id}
          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium">
              <span className="font-mono">#{order.order_number}</span>
              <span className="text-muted-foreground">·</span>
              <span className="truncate">
                {order.table_label ? `Table ${order.table_label}` : ORDER_TYPE_LABEL[order.type]}
              </span>
            </p>
            <p className="text-muted-foreground text-xs">
              {order.item_count} {order.item_count === 1 ? "item" : "items"} ·{" "}
              {timeLabel(order.created_at, timeZone)}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Badge className={cn("border-0", STATUS_STYLE[order.status])}>
              {ORDER_STATUS_LABEL[order.status]}
            </Badge>
            {order.amount !== null ? (
              <span className="text-sm tabular-nums">
                {formatMoney(order.amount, currency)}
                {!order.invoiced ? (
                  <span className="text-muted-foreground ml-1 text-xs">(before tax)</span>
                ) : null}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
