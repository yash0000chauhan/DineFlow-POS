import type { Metadata } from "next";

import { AccessDenied } from "@/components/shared/access-denied";
import { MenuManager } from "@/features/menu/components/menu-manager";
import { getMenu } from "@/features/menu/queries";
import { menuFiltersSchema } from "@/features/menu/schemas";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Menu" };

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "menu:view")) return <AccessDenied role={membership.role} />;

  const params = await searchParams;
  const filters = menuFiltersSchema.parse({
    q: typeof params.q === "string" ? params.q : "",
    category: params.category,
    status: params.status,
    view: params.view,
  });
  const action =
    params.action === "new-item" || params.action === "new-category" ? params.action : null;

  const [restaurant, menu] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getMenu(membership.restaurantId, filters),
  ]);

  return (
    <MenuManager
      categories={menu.categories}
      items={menu.items}
      totalActiveItems={menu.totalActiveItems}
      filters={filters}
      currency={restaurant.currency}
      canManage={can(membership.role, "menu:manage")}
      initialAction={action}
    />
  );
}
