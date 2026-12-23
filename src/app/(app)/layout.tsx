import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { requireAppContext } from "@/lib/auth/session";
import { navigationFor } from "@/lib/modules";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const context = await requireAppContext();
  const moduleKeys = navigationFor(context.membership.role).map((mod) => mod.key);

  return (
    <div className="min-h-dvh lg:pl-64">
      <AppSidebar
        moduleKeys={moduleKeys}
        restaurantName={context.membership.restaurantName}
        role={context.membership.role}
      />
      <div className="flex min-h-dvh flex-col">
        <AppHeader context={context} moduleKeys={moduleKeys} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
