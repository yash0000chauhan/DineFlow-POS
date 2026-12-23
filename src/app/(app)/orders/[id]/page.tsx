import { ArrowLeft, CreditCard, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AccessDenied } from "@/components/shared/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getInvoiceIdForOrder } from "@/features/billing/queries";
import { CancelItemButton, OrderActions } from "@/features/orders/components/order-actions";
import {
  formatDateTime,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_STYLE,
  PAYMENT_STATE_LABEL,
} from "@/features/orders/format";
import { getOrderDetail, getPaymentStates } from "@/features/orders/queries";
import { ORDER_TYPE_LABEL } from "@/features/orders/schemas";
import { estimateTotals } from "@/features/pos/cart";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Order details" };

const KITCHEN_LABEL = {
  pending: "Waiting",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
} as const;

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { membership } = await requireAppContext();
  const role = membership.role;
  if (!can(role, "orders:view")) return <AccessDenied role={role} />;

  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const [restaurant, order] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getOrderDetail(membership.restaurantId, id.data),
  ]);
  if (!order) notFound();

  const showAmounts = can(role, "orders:amounts");
  const showPayments = can(role, "invoices:view");
  const payment = showPayments ? (await getPaymentStates([order.id])).get(order.id) : undefined;
  const tz = restaurant.timezone;
  const open = order.status === "open";
  const activeLines = order.lines.filter((l) => l.kitchenStatus !== "cancelled");
  const hasSent = activeLines.some((l) => l.sentAt !== null);
  const hasUnsent = activeLines.some((l) => l.sentAt === null);
  const canOrder = can(role, "pos:use");
  const canVoid = can(role, "orders:void_sent");
  const canBill = can(role, "billing:manage");
  const invoiceId =
    showPayments && order.status === "paid" ? await getInvoiceIdForOrder(order.id) : null;
  const totals = estimateTotals(activeLines, {
    taxRateBps: restaurant.tax_rate_bps,
    serviceChargeBps: restaurant.service_charge_bps,
  });

  const details: [string, string][] = [
    ["Type", ORDER_TYPE_LABEL[order.type]],
    ["Table", order.tableLabel ?? "—"],
    ["Guests", order.guests ? String(order.guests) : "—"],
    ["Taken by", order.staffName ?? "—"],
    ["Placed", formatDateTime(order.createdAt, tz)],
    ["Closed", order.closedAt ? formatDateTime(order.closedAt, tz) : "—"],
  ];
  if (order.customerName || order.customerPhone) {
    details.push([
      "Customer",
      [order.customerName, order.customerPhone].filter(Boolean).join(" · "),
    ]);
  }
  if (order.deliveryAddress) details.push(["Delivery address", order.deliveryAddress]);
  if (showPayments) details.push(["Payment", PAYMENT_STATE_LABEL[payment?.state ?? "not_billed"]]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" className="-ml-2 h-9">
        <Link href="/orders">
          <ArrowLeft className="size-4" aria-hidden />
          All orders
        </Link>
      </Button>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <h1 className="font-mono text-2xl font-semibold tracking-tight">
            Order #{order.orderNumber}
          </h1>
          <div className="flex flex-wrap gap-2">
            <Badge className={cn("border-0", ORDER_STATUS_STYLE[order.status])}>
              {ORDER_STATUS_LABEL[order.status]}
            </Badge>
            {order.heldAt && open ? <Badge variant="secondary">On hold</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {open && canBill && activeLines.length > 0 ? (
            <Button asChild className="h-10">
              <Link href={`/orders/${order.id}/checkout`}>
                <CreditCard className="size-4" aria-hidden />
                Checkout
              </Link>
            </Button>
          ) : null}
          {invoiceId ? (
            <Button asChild variant="outline" className="h-10">
              <Link href={`/invoices/${invoiceId}`}>
                <ReceiptText className="size-4" aria-hidden />
                View invoice
              </Link>
            </Button>
          ) : null}
          {open && canOrder ? (
            <OrderActions
              orderId={order.id}
              orderNumber={order.orderNumber}
              canEdit
              canCancel={!hasSent || canVoid}
              hasUnsent={hasUnsent}
            />
          ) : null}
        </div>
      </div>

      {order.cancelReason ? (
        <p className="border-destructive/30 bg-destructive/5 rounded-lg border px-4 py-3 text-sm">
          <span className="font-medium">Cancelled:</span> {order.cancelReason}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4 sm:pl-6">Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  {showAmounts ? <TableHead className="text-right">Amount</TableHead> : null}
                  <TableHead>Kitchen</TableHead>
                  {open && canVoid ? (
                    <TableHead className="pr-4 sm:pr-6">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lines.map((line) => (
                  <TableRow
                    key={line.id}
                    className={cn(
                      line.kitchenStatus === "cancelled" && "text-muted-foreground line-through",
                    )}
                    data-testid="order-line"
                  >
                    <TableCell className="pl-4 whitespace-normal sm:pl-6">
                      <p className="font-medium">{line.name}</p>
                      {line.notes ? (
                        <p className="text-muted-foreground text-xs no-underline">{line.notes}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                    {showAmounts ? (
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(line.unitPrice * line.quantity, restaurant.currency)}
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <span className="text-sm">
                        {line.sentAt === null && line.kitchenStatus === "pending"
                          ? "Not sent"
                          : KITCHEN_LABEL[line.kitchenStatus]}
                      </span>
                      {line.kotNumber ? (
                        <span className="text-muted-foreground block text-xs">
                          KOT {line.kotNumber}
                        </span>
                      ) : null}
                    </TableCell>
                    {open && canVoid ? (
                      <TableCell className="pr-4 text-right sm:pr-6">
                        {line.kitchenStatus !== "cancelled" &&
                        line.sentAt &&
                        activeLines.length > 1 ? (
                          <CancelItemButton itemId={line.id} itemName={line.name} />
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {details.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          {showAmounts && order.status !== "cancelled" ? (
            <Card>
              <CardHeader>
                <CardTitle>{payment?.total != null ? "Invoice" : "Estimated bill"}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm" data-testid="order-totals">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="tabular-nums">
                      {formatMoney(order.subtotal, restaurant.currency)}
                    </dd>
                  </div>
                  {payment?.total != null ? (
                    <div className="flex justify-between border-t pt-2 font-semibold">
                      <dt>Invoice total</dt>
                      <dd className="tabular-nums">
                        {formatMoney(payment.total, restaurant.currency)}
                      </dd>
                    </div>
                  ) : (
                    <>
                      {restaurant.service_charge_bps > 0 ? (
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">Service charge</dt>
                          <dd className="tabular-nums">
                            {formatMoney(totals.serviceCharge, restaurant.currency)}
                          </dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">
                          Tax ({restaurant.tax_rate_bps / 100}%)
                        </dt>
                        <dd className="tabular-nums">
                          {formatMoney(totals.tax, restaurant.currency)}
                        </dd>
                      </div>
                      <div className="flex justify-between border-t pt-2 font-semibold">
                        <dt>Estimated total</dt>
                        <dd className="tabular-nums">
                          {formatMoney(totals.total, restaurant.currency)}
                        </dd>
                      </div>
                      <p className="text-muted-foreground text-xs">
                        Billing and payment are completed at checkout.
                      </p>
                    </>
                  )}
                </dl>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
