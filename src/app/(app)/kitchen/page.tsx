import type { Metadata } from "next";

import { AccessDenied } from "@/components/shared/access-denied";
import { KitchenBoard } from "@/features/kitchen/components/kitchen-board";
import { getKitchenTickets } from "@/features/kitchen/queries";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Kitchen" };

export default async function KitchenPage() {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "kitchen:view")) return <AccessDenied role={membership.role} />;

  const [restaurant, tickets] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getKitchenTickets(membership.restaurantId),
  ]);
  return (
    <KitchenBoard
      tickets={tickets}
      generatedAt={new Date().toISOString()}
      timeZone={restaurant.timezone}
    />
  );
}
