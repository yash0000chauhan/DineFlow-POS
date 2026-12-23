import { ChevronLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AccessDenied } from "@/components/shared/access-denied";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { OrdersToolbar } from "@/features/orders/components/orders-toolbar";
import {
  formatDateTime,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  PAYMENT_STATE_LABEL,
} from "@/features/orders/format";
import { ordersHref } from "@/features/orders/orders-url";
import { getPaymentStates, listOrders } from "@/features/orders/queries";
import { ORDER_TYPE_LABEL, ORDERS_PAGE_SIZE, ordersFilterSchema } from "@/features/orders/schemas";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireAppContext();
  const role = membership.role;
  if (!can(role, "orders:view")) return <AccessDenied role={role} />;

  const params = await searchParams;
  const filters = ordersFilterSchema.parse({
    q: typeof params.q === "string" ? params.q : "",
    status: params.status,
    type: params.type,
    range: params.range,
    page: params.page,
  });
  const restaurant = await getRestaurant(membership.restaurantId);
  const { rows, total } = await listOrders(membership.restaurantId, restaurant.timezone, filters);
  const showAmounts = can(role, "orders:amounts");
  const showPayments = can(role, "invoices:view");
  const payments = showPayments ? await getPaymentStates(rows.map((r) => r.id)) : new Map();
  const pages = Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Every dine-in, takeaway and delivery order."
        actions={
          can(role, "pos:use") ? (
            <Button asChild className="h-10">
              <Link href="/pos">
                <Plus className="size-4" aria-hidden />
                New order
              </Link>
            </Button>
          ) : null
        }
      />
      <OrdersToolbar filters={filters} />

      <p className="text-muted-foreground text-sm" data-testid="orders-count" aria-live="polite">
        {total} {total === 1 ? "order" : "orders"}
      </p>

      {rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No orders match these filters"
          description="Try a longer date range or clear the search."
          action={
            <Button asChild variant="outline">
              <Link href="/orders?range=all">Show all orders</Link>
            </Button>
          }
        />
      ) : (
        <div className="bg-card overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead className="hidden md:table-cell">Type</TableHead>
                <TableHead className="hidden lg:table-cell">Staff</TableHead>
                <TableHead className="hidden sm:table-cell">Placed</TableHead>
                <TableHead>Status</TableHead>
                {showPayments ? (
                  <TableHead className="hidden lg:table-cell">Payment</TableHead>
                ) : null}
                {showAmounts ? <TableHead className="text-right">Amount</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((order) => {
                const payment = payments.get(order.id);
                return (
                  <TableRow
                    key={order.id}
                    data-testid="order-row"
                    aria-label={`Order ${order.orderNumber}`}
                  >
                    <TableCell>
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-primary font-mono font-medium hover:underline"
                      >
                        #{order.orderNumber}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {order.tableLabel
                          ? `Table ${order.tableLabel}`
                          : (order.customerName ?? ORDER_TYPE_LABEL[order.type])}
                      </p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {ORDER_TYPE_LABEL[order.type]}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{order.staffName ?? "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {formatDateTime(order.createdAt, restaurant.timezone)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge className={cn("border-0", ORDER_STATUS_STYLE[order.status])}>
                          {ORDER_STATUS_LABEL[order.status]}
                        </Badge>
                        {order.held ? <Badge variant="secondary">On hold</Badge> : null}
                      </div>
                    </TableCell>
                    {showPayments ? (
                      <TableCell className="hidden lg:table-cell">
                        {order.status === "cancelled"
                          ? "—"
                          : PAYMENT_STATE_LABEL[
                              (payment?.state ?? "not_billed") as keyof typeof PAYMENT_STATE_LABEL
                            ]}
                      </TableCell>
                    ) : null}
                    {showAmounts ? (
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(payment?.total ?? order.subtotal, restaurant.currency)}
                        {payment?.total == null ? (
                          <span className="text-muted-foreground block text-xs">before tax</span>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {pages > 1 ? (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-2">
          <p className="text-muted-foreground text-sm">
            Page {filters.page} of {pages}
          </p>
          <div className="flex gap-2">
            {filters.page > 1 ? (
              <Button asChild variant="outline" className="h-10">
                <Link href={ordersHref(filters, { page: filters.page - 1 })}>
                  <ChevronLeft className="size-4" aria-hidden />
                  Previous
                </Link>
              </Button>
            ) : null}
            {filters.page < pages ? (
              <Button asChild variant="outline" className="h-10">
                <Link href={ordersHref(filters, { page: filters.page + 1 })}>
                  Next
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
