import { ArrowLeft, CircleAlert, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { AccessDenied } from "@/components/shared/access-denied";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckoutForm } from "@/features/billing/components/checkout-form";
import { getInvoiceIdForOrder } from "@/features/billing/queries";
import { getOrderDetail } from "@/features/orders/queries";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Checkout" };

function Blocked({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <Card className="mx-auto max-w-lg" data-testid="checkout-blocked">
      <CardContent className="space-y-4 p-6 text-center sm:p-8">
        <CircleAlert className="text-primary mx-auto size-10" aria-hidden />
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-muted-foreground text-sm">{children}</p>
        <div className="flex flex-wrap justify-center gap-2">{action}</div>
      </CardContent>
    </Card>
  );
}

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "billing:manage")) return <AccessDenied role={membership.role} />;

  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [restaurant, order] = await Promise.all([
    getRestaurant(membership.restaurantId),
    getOrderDetail(membership.restaurantId, id.data),
  ]);
  if (!order) notFound();

  const lines = order.lines.filter((l) => l.kitchenStatus !== "cancelled");
  const unsent = lines.filter((l) => l.sentAt === null);
  const backToOrder = (
    <Button asChild variant="outline" className="h-11">
      <Link href={`/orders/${order.id}`}>View order</Link>
    </Button>
  );

  let blocked: ReactNode = null;
  if (order.status === "paid") {
    const invoiceId = await getInvoiceIdForOrder(order.id);
    blocked = (
      <Blocked
        title="This order is already paid"
        action={
          invoiceId ? (
            <Button asChild className="h-11">
              <Link href={`/invoices/${invoiceId}`}>
                <ReceiptText className="size-4" aria-hidden />
                View invoice
              </Link>
            </Button>
          ) : (
            backToOrder
          )
        }
      >
        Order #{order.orderNumber} has been settled. Each order can be billed only once.
      </Blocked>
    );
  } else if (order.status === "cancelled") {
    blocked = (
      <Blocked title="This order was cancelled" action={backToOrder}>
        Cancelled orders can&apos;t be billed.
        {order.cancelReason ? ` Reason: ${order.cancelReason}` : ""}
      </Blocked>
    );
  } else if (order.status !== "open") {
    blocked = (
      <Blocked title="This order can't be billed" action={backToOrder}>
        Only open orders can be billed.
      </Blocked>
    );
  } else if (lines.length === 0) {
    blocked = (
      <Blocked title="Nothing to bill" action={backToOrder}>
        This order has no items.
      </Blocked>
    );
  } else if (unsent.length > 0) {
    blocked = (
      <Blocked
        title="Send the remaining items first"
        action={
          <>
            <Button asChild className="h-11">
              <Link href={`/pos?order=${order.id}`}>Open in POS</Link>
            </Button>
            {backToOrder}
          </>
        }
      >
        {unsent.length === 1 ? "1 item hasn't" : `${unsent.length} items haven't`} been sent to the
        kitchen yet. Send or remove {unsent.length === 1 ? "it" : "them"} in the POS before billing,
        so the bill matches what the kitchen prepares.
      </Blocked>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Button asChild variant="ghost" className="-ml-2 h-9">
        <Link href={`/orders/${order.id}`}>
          <ArrowLeft className="size-4" aria-hidden />
          Order #{order.orderNumber}
        </Link>
      </Button>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Checkout · Order #{order.orderNumber}
        </h1>
        <p className="text-muted-foreground text-sm">
          Review the bill, apply any discount and record how the guest paid.
        </p>
      </div>
      {blocked ?? (
        <CheckoutForm
          order={{
            id: order.id,
            number: order.orderNumber,
            type: order.type,
            tableLabel: order.tableLabel,
            guests: order.guests,
            customerName: order.customerName,
            lines: lines.map((l) => ({
              id: l.id,
              name: l.name,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              notes: l.notes,
            })),
          }}
          currency={restaurant.currency}
          taxRateBps={restaurant.tax_rate_bps}
          serviceChargeBps={restaurant.service_charge_bps}
          gstin={restaurant.gstin}
        />
      )}
    </div>
  );
}
