import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  IndianRupee,
  LayoutGrid,
  ReceiptText,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { PaymentChart } from "@/features/dashboard/components/payment-chart";
import { QuickActions } from "@/features/dashboard/components/quick-actions";
import { RangeFilter } from "@/features/dashboard/components/range-filter";
import { RecentOrders } from "@/features/dashboard/components/recent-orders";
import { TopItems } from "@/features/dashboard/components/top-items";
import { TrendChart } from "@/features/dashboard/components/trend-chart";
import { percent } from "@/features/dashboard/format";
import { getDashboardMetrics, getLowStock } from "@/features/dashboard/queries";
import { DASHBOARD_RANGES, dashboardRangeSchema } from "@/features/dashboard/schemas";
import { getRestaurant } from "@/features/restaurant/queries";
import { can, ROLE_LABEL } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { greetingFor } from "@/lib/greeting";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { user, membership } = await requireAppContext();
  const role = membership.role;
  const range = dashboardRangeSchema.parse((await searchParams).range);
  const showInventory = can(role, "inventory:view");

  const [restaurant, metrics, lowStock] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getDashboardMetrics(membership.restaurantId, range),
    showInventory ? getLowStock(membership.restaurantId) : Promise.resolve([]),
  ]);

  const { summary } = metrics;
  const finance = metrics.can_view_finance;
  const currency = restaurant.currency;
  const rangeLabel = DASHBOARD_RANGES.find((r) => r.key === range)!.label.toLowerCase();
  const hasSales = summary.completed_orders > 0;
  const firstName = user.fullName?.split(" ")[0];
  const today = new Date().toLocaleDateString("en-IN", {
    timeZone: restaurant.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="text-muted-foreground text-sm">{today}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greetingFor(new Date(), restaurant.timezone)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-muted-foreground text-sm">
            {restaurant.name} · {ROLE_LABEL[role]}
          </p>
        </div>
        <QuickActions role={role} />
      </div>

      <RangeFilter active={range} />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {finance ? (
          <KpiCard
            testId="kpi-revenue"
            label="Revenue"
            value={formatMoney(summary.revenue ?? 0, currency)}
            detail={`${summary.invoice_count ?? 0} invoices ${rangeLabel}`}
            icon={IndianRupee}
          />
        ) : null}
        <KpiCard
          testId="kpi-orders"
          label="Completed orders"
          value={String(summary.completed_orders)}
          detail={`${summary.open_orders} in progress now`}
          icon={ShoppingBag}
        />
        {finance ? (
          <KpiCard
            testId="kpi-aov"
            label="Average order value"
            value={
              summary.average_order_value !== null
                ? formatMoney(summary.average_order_value, currency)
                : "—"
            }
            detail={
              summary.average_order_value !== null
                ? "Per invoice, incl. GST"
                : "No invoices in this period"
            }
            icon={ReceiptText}
          />
        ) : null}
        <KpiCard
          testId="kpi-occupancy"
          label="Table occupancy"
          value={`${percent(summary.tables_occupied, summary.tables_total)}%`}
          detail={`${summary.tables_occupied} of ${summary.tables_total} tables occupied now`}
          icon={LayoutGrid}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{finance ? "Revenue trend" : "Orders trend"}</CardTitle>
            <CardDescription>
              {metrics.range.bucket === "hour" ? "By hour" : "By day"}, {rangeLabel} (
              {metrics.range.timezone})
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasSales ? (
              <TrendChart
                points={metrics.trend}
                unit={metrics.range.bucket}
                metric={finance ? "revenue" : "orders"}
                currency={currency}
              />
            ) : (
              <EmptyState
                icon={BarChart3}
                title={`No completed orders ${rangeLabel}`}
                description="Revenue appears here as soon as bills are settled."
                className="h-64"
                action={
                  range !== "30d" ? (
                    <Button asChild variant="outline">
                      <Link href="/dashboard?range=30d">Show last 30 days</Link>
                    </Button>
                  ) : null
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment methods</CardTitle>
            <CardDescription>Collected {rangeLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            {!finance ? (
              <EmptyState
                icon={Wallet}
                title="Restricted"
                description="Payment details are visible to owners, managers and cashiers."
              />
            ) : metrics.payment_methods.length > 0 ? (
              <PaymentChart methods={metrics.payment_methods} currency={currency} />
            ) : (
              <EmptyState
                icon={Wallet}
                title="No payments recorded"
                description={`Nothing collected ${rangeLabel}.`}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Best sellers</CardTitle>
            <CardDescription>Top items by quantity, {rangeLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.top_items.length > 0 ? (
              <TopItems items={metrics.top_items} currency={currency} />
            ) : (
              <EmptyState
                icon={ShoppingBag}
                title="No items sold yet"
                description="Best sellers appear once orders are completed."
              />
            )}
          </CardContent>
        </Card>

        <Card className={showInventory ? "" : "xl:col-span-2"}>
          <CardHeader>
            <CardTitle>Recent orders</CardTitle>
            <CardDescription>Latest activity across all channels</CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.recent_orders.length > 0 ? (
              <RecentOrders
                orders={metrics.recent_orders}
                currency={currency}
                timeZone={restaurant.timezone}
              />
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="No orders yet"
                description="Orders taken at the POS will show up here."
              />
            )}
          </CardContent>
        </Card>

        {showInventory ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="text-warning size-4" aria-hidden />
                Low stock
              </CardTitle>
              <CardDescription>Items at or below their reorder level</CardDescription>
            </CardHeader>
            <CardContent>
              {lowStock.length === 0 ? (
                <p className="text-muted-foreground text-sm">All stock is above reorder levels.</p>
              ) : (
                <ul className="space-y-2" data-testid="low-stock-list">
                  {lowStock.map((item) => (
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
  );
}
