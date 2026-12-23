import "server-only";

import type { OrderType } from "@/features/orders/schemas";
import { createClient } from "@/lib/supabase/server";

import type { TicketStage } from "./schemas";

/** Voided lines and cancelled orders stay visible this long so the kitchen notices them. */
export const CANCELLED_VISIBLE_MINUTES = 15;

export type KitchenTicketLine = {
  id: string;
  name: string;
  quantity: number;
  notes: string | null;
  cancelled: boolean;
};

export type KitchenTicket = {
  key: string;
  orderId: string;
  orderNumber: number;
  kotNumber: number;
  orderType: OrderType;
  tableLabel: string | null;
  customerName: string | null;
  orderNotes: string | null;
  sentAt: string;
  stage: TicketStage;
  /** Every line on the ticket was cancelled: the kitchen must not prepare it. */
  withdrawn: boolean;
  orderCancelled: boolean;
  cancelReason: string | null;
  lines: KitchenTicketLine[];
};

const RANK: Record<TicketStage, number> = { pending: 0, preparing: 1, ready: 2 };

/**
 * Open kitchen tickets (one per order and KOT number) without any prices. Payment state is not
 * considered: a paid order still shows until its food is served.
 */
export async function getKitchenTickets(restaurantId: string): Promise<KitchenTicket[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - CANCELLED_VISIBLE_MINUTES * 60_000).toISOString();
  const { data: items, error } = await supabase
    .from("order_items")
    .select(
      "id, order_id, item_name, quantity, notes, kitchen_status, kot_number, sent_at, updated_at",
    )
    .eq("restaurant_id", restaurantId)
    .not("sent_at", "is", null)
    .not("kot_number", "is", null)
    .or(
      `kitchen_status.in.(pending,preparing,ready),and(kitchen_status.eq.cancelled,updated_at.gte.${since})`,
    )
    .order("sent_at")
    .limit(1000);
  if (error) throw new Error(`Could not load kitchen tickets: ${error.message}`);
  if (items.length === 0) return [];

  const orderIds = [...new Set(items.map((i) => i.order_id))];
  const { data: orders, error: orderError } = await supabase
    .from("orders")
    .select("id, order_number, type, table_id, customer_name, notes, status, cancel_reason")
    .in("id", orderIds);
  if (orderError) throw new Error(`Could not load orders: ${orderError.message}`);
  const tableIds = [...new Set(orders.map((o) => o.table_id).filter((id): id is string => !!id))];
  const { data: tables, error: tableError } = tableIds.length
    ? await supabase.from("dining_tables").select("id, label").in("id", tableIds)
    : { data: [] as { id: string; label: string }[], error: null };
  if (tableError) throw new Error(`Could not load tables: ${tableError.message}`);

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const labelById = new Map(tables.map((t) => [t.id, t.label]));
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    const key = `${item.order_id}:${item.kot_number}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const tickets: KitchenTicket[] = [];
  for (const [key, lines] of groups) {
    const order = orderById.get(lines[0]!.order_id);
    if (!order) continue;
    const active = lines.filter(
      (l) => l.kitchen_status !== "cancelled" && l.kitchen_status !== "served",
    );
    const orderCancelled = order.status === "cancelled";
    const stage = active.length
      ? active.reduce<TicketStage>((min, l) => {
          const s = l.kitchen_status as TicketStage;
          return RANK[s] < RANK[min] ? s : min;
        }, "ready")
      : "pending";
    tickets.push({
      key,
      orderId: order.id,
      orderNumber: order.order_number,
      kotNumber: lines[0]!.kot_number!,
      orderType: order.type,
      tableLabel: order.table_id ? (labelById.get(order.table_id) ?? null) : null,
      customerName: order.customer_name,
      orderNotes: order.notes,
      sentAt: lines.reduce((min, l) => (l.sent_at! < min ? l.sent_at! : min), lines[0]!.sent_at!),
      stage,
      withdrawn: active.length === 0,
      orderCancelled,
      cancelReason: order.cancel_reason,
      lines: lines.map((l) => ({
        id: l.id,
        name: l.item_name,
        quantity: l.quantity,
        notes: l.notes,
        cancelled: l.kitchen_status === "cancelled",
      })),
    });
  }
  return tickets.sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.kotNumber - b.kotNumber);
}
