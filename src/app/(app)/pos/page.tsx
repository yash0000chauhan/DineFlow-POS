import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { AccessDenied } from "@/components/shared/access-denied";
import { getActiveTables, getOrderDetail, getPosMenu } from "@/features/orders/queries";
import { type ExistingOrder, PosTerminal } from "@/features/pos/components/pos-terminal";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Point of Sale" };

const uuid = z.uuid().optional().catch(undefined);

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; table?: string }>;
}) {
  const { user, membership } = await requireAppContext();
  if (!can(membership.role, "pos:use")) return <AccessDenied role={membership.role} />;

  const params = await searchParams;
  const orderId = uuid.parse(params.order);
  const tableId = uuid.parse(params.table);
  const restaurantId = membership.restaurantId;

  const [restaurant, menu, tables, order] = await Promise.all([
    getRestaurant(restaurantId),
    getPosMenu(restaurantId),
    getActiveTables(restaurantId),
    orderId ? getOrderDetail(restaurantId, orderId) : Promise.resolve(null),
  ]);

  if (orderId && !order) notFound();
  if (order && order.status !== "open") redirect(`/orders/${order.id}`);

  const itemsById = new Map(menu.items.map((i) => [i.id, i]));
  const existingOrder: ExistingOrder | null = order
    ? {
        id: order.id,
        orderNumber: order.orderNumber,
        type: order.type,
        tableId: order.tableId,
        guests: order.guests,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        deliveryAddress: order.deliveryAddress,
        notes: order.notes,
        unsentLines: order.lines
          .filter((l) => l.sentAt === null && l.kitchenStatus === "pending" && l.menuItemId)
          .map((l) => {
            const item = itemsById.get(l.menuItemId!);
            return {
              key: l.id,
              menuItemId: l.menuItemId!,
              name: l.name,
              unitPrice: item?.price ?? l.unitPrice,
              quantity: l.quantity,
              notes: l.notes ?? "",
              imageUrl: item?.imageUrl ?? null,
              isVeg: item?.isVeg ?? true,
            };
          }),
        sentLines: order.lines.filter((l) => l.sentAt !== null),
      }
    : null;

  const presetTable = tableId ? tables.find((t) => t.id === tableId) : undefined;
  if (presetTable?.activeOrderId && !orderId) redirect(`/pos?order=${presetTable.activeOrderId}`);

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Point of Sale</h1>
      <PosTerminal
        key={order?.id ?? "new"}
        ownerKey={`${user.id}:${restaurantId}`}
        currency={restaurant.currency}
        rates={{
          taxRateBps: restaurant.tax_rate_bps,
          serviceChargeBps: restaurant.service_charge_bps,
        }}
        categories={menu.categories}
        items={menu.items}
        tables={tables}
        existingOrder={existingOrder}
        presetTableId={presetTable && !presetTable.activeOrderId ? presetTable.id : null}
        canCheckout={can(membership.role, "billing:manage")}
      />
    </div>
  );
}
