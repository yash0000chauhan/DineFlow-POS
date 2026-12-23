import type { Metadata } from "next";

import { AccessDenied } from "@/components/shared/access-denied";
import { getRestaurant } from "@/features/restaurant/queries";
import { TablesBoard } from "@/features/tables/components/tables-board";
import { getFloor } from "@/features/tables/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tables" };

export default async function TablesPage() {
  const { membership } = await requireAppContext();
  const role = membership.role;
  if (!can(role, "tables:view")) return <AccessDenied role={role} />;

  const [restaurant, tables] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getFloor(membership.restaurantId),
  ]);

  return (
    <TablesBoard
      tables={tables}
      currency={restaurant.currency}
      timeZone={restaurant.timezone}
      canManage={can(role, "tables:manage")}
      canOrder={can(role, "pos:use")}
      canBill={can(role, "billing:manage")}
      showAmounts={can(role, "orders:amounts")}
    />
  );
}
