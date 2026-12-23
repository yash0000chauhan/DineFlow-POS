import type { AppContext } from "@/lib/auth/session";

import { MobileNav } from "./mobile-nav";
import { RestaurantSwitcher } from "./restaurant-switcher";
import { UserMenu } from "./user-menu";

export function AppHeader({ context, moduleKeys }: { context: AppContext; moduleKeys: string[] }) {
  const { user, membership, memberships } = context;
  return (
    <header className="bg-background/90 sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 backdrop-blur sm:px-6 lg:px-8 print:hidden">
      <MobileNav moduleKeys={moduleKeys} restaurantName={membership.restaurantName} />
      <div className="min-w-0 flex-1">
        {memberships.length > 1 ? (
          <RestaurantSwitcher activeId={membership.restaurantId} options={memberships} />
        ) : (
          <p className="truncate text-sm font-semibold" data-testid="active-restaurant">
            {membership.restaurantName}
          </p>
        )}
      </div>
      <UserMenu fullName={user.fullName} email={user.email} role={membership.role} />
    </header>
  );
}
