import type { Metadata } from "next";

import { AccessDenied } from "@/components/shared/access-denied";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsForm } from "@/features/restaurant/components/settings-form";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "settings:view")) return <AccessDenied role={membership.role} />;

  const restaurant = await getRestaurant(membership.restaurantId);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Restaurant settings"
        description="Business details, tax and invoice configuration. Changes are recorded in the audit log."
      />
      <SettingsForm key={restaurant.updated_at} restaurant={restaurant} />
    </div>
  );
}
