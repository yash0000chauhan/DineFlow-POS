import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AccessDenied } from "@/components/shared/access-denied";
import { Button } from "@/components/ui/button";
import { InvoiceActions } from "@/features/billing/components/invoice-actions";
import { InvoiceDocument, InvoiceReceipt } from "@/features/billing/components/invoice-document";
import { getInvoice } from "@/features/billing/queries";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "invoices:view")) return <AccessDenied role={membership.role} />;

  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const restaurant = await getRestaurant(membership.restaurantId);
  const invoice = await getInvoice(membership.restaurantId, id.data, {
    currency: restaurant.currency,
    timeZone: restaurant.timezone,
  });
  if (!invoice) notFound();
  const autoPrint = (await searchParams).print === "1";

  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none print:space-y-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex flex-wrap gap-1">
          <Button asChild variant="ghost" className="-ml-2 h-9">
            <Link href="/invoices">
              <ArrowLeft className="size-4" aria-hidden />
              All invoices
            </Link>
          </Button>
          <Button asChild variant="ghost" className="h-9">
            <Link href={`/orders/${invoice.order.id}`}>Order #{invoice.order.number}</Link>
          </Button>
        </div>
        <InvoiceActions
          invoiceId={invoice.id}
          invoiceNumber={invoice.invoiceNumber}
          autoPrint={autoPrint}
        />
      </div>
      <h1 className="sr-only">Invoice {invoice.invoiceNumber}</h1>
      <InvoiceDocument invoice={invoice} />
      <InvoiceReceipt invoice={invoice} />
    </div>
  );
}
