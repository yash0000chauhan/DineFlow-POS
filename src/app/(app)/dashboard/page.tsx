import { AlertTriangle, BookOpen, LayoutGrid, Settings, Users, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDashboardOverview } from "@/features/dashboard/queries";
import { getRestaurant } from "@/features/restaurant/queries";
import { can, ROLE_LABEL } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { greetingFor } from "@/lib/greeting";

export const metadata: Metadata = { title: "Dashboard" };

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof BookOpen;
}) {
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardDescription className="font-medium">{label}</CardDescription>
        <span className="bg-accent text-primary flex size-8 items-center justify-center rounded-lg">
          <Icon className="size-4" aria-hidden />
        </span>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        <p className="text-muted-foreground mt-1 text-sm">{detail}</p>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const { user, membership } = await requireAppContext();
  const role = membership.role;
  const [restaurant, overview] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getDashboardOverview(membership.restaurantId, {
      includeInventory: can(role, "inventory:view"),
    }),
  ]);
  const firstName = user.fullName?.split(" ")[0];
  const showEmails = can(role, "staff:view");

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${greetingFor(new Date(), restaurant.timezone)}${firstName ? `, ${firstName}` : ""}`}
        description={`Here is how ${restaurant.name} is set up.`}
        actions={
          can(role, "settings:edit") ? (
            <Button asChild variant="outline" className="h-10">
              <Link href="/settings">
                <Settings className="size-4" aria-hidden />
                Restaurant settings
              </Link>
            </Button>
          ) : null
        }
      />

      <section aria-label="Overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Menu items"
          value={String(overview.menu.total)}
          detail={`${overview.menu.available} available · ${overview.menu.categories} categories`}
          icon={BookOpen}
        />
        <StatCard
          label="Tables"
          value={String(overview.floor.tables)}
          detail={`${overview.floor.seats} seats across ${overview.floor.areas.length} ${overview.floor.areas.length === 1 ? "area" : "areas"}`}
          icon={LayoutGrid}
        />
        <StatCard
          label="Team"
          value={String(overview.team.length)}
          detail="Active staff accounts"
          icon={UsersRound}
        />
        <StatCard
          label="Customers"
          value={String(overview.customers)}
          detail="Saved customer profiles"
          icon={Users}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Team</CardTitle>
            <CardDescription>Everyone with access to {restaurant.name}.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y" data-testid="team-list">
              {overview.team.map((member) => (
                <li
                  key={member.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    {showEmails && member.email ? (
                      <p className="text-muted-foreground truncate text-xs">{member.email}</p>
                    ) : null}
                  </div>
                  <Badge variant={member.role === "owner" ? "default" : "secondary"}>
                    {ROLE_LABEL[member.role]}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Billing setup</CardTitle>
              <CardDescription>Applied to every new bill.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <dt className="text-muted-foreground">GST rate</dt>
                <dd className="text-right font-medium tabular-nums">
                  {restaurant.tax_rate_bps / 100}%
                </dd>
                <dt className="text-muted-foreground">Service charge</dt>
                <dd className="text-right font-medium tabular-nums">
                  {restaurant.service_charge_bps / 100}%
                </dd>
                <dt className="text-muted-foreground">Currency</dt>
                <dd className="text-right font-medium">{restaurant.currency}</dd>
                <dt className="text-muted-foreground">Invoice prefix</dt>
                <dd className="text-right font-mono font-medium">{restaurant.invoice_prefix}</dd>
                <dt className="text-muted-foreground">GSTIN</dt>
                <dd className="truncate text-right font-mono font-medium">
                  {restaurant.gstin ?? "Not set"}
                </dd>
              </dl>
            </CardContent>
          </Card>

          {can(role, "inventory:view") ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="text-warning size-4" aria-hidden />
                  Low stock
                </CardTitle>
                <CardDescription>Items at or below their reorder level.</CardDescription>
              </CardHeader>
              <CardContent>
                {overview.lowStock.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    All stock is above reorder levels.
                  </p>
                ) : (
                  <ul className="space-y-2" data-testid="low-stock-list">
                    {overview.lowStock.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate">{item.name}</span>
                        <span className="text-warning shrink-0 font-medium tabular-nums">
                          {item.onHand} / {item.reorderLevel} {item.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
