import { ChevronLeft, ChevronRight, Download, ReceiptText } from "lucide-react";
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
import { InvoicesToolbar } from "@/features/billing/components/invoices-toolbar";
import { invoicesHref } from "@/features/billing/invoices-url";
import { listInvoices } from "@/features/billing/queries";
import {
  INVOICES_PAGE_SIZE,
  invoicesFilterSchema,
  PAYMENT_METHOD_LABEL,
  type PaymentMethod,
} from "@/features/billing/schemas";
import { formatDateTime } from "@/features/orders/format";
import { ORDER_TYPE_LABEL } from "@/features/orders/schemas";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "invoices:view")) return <AccessDenied role={membership.role} />;

  const params = await searchParams;
  const filters = invoicesFilterSchema.parse({
    q: typeof params.q === "string" ? params.q : "",
    range: params.range,
    method: params.method,
    page: params.page,
  });
  const restaurant = await getRestaurant(membership.restaurantId);
  const { rows, total } = await listInvoices(membership.restaurantId, restaurant.timezone, filters);
  const pages = Math.max(1, Math.ceil(total / INVOICES_PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Issued invoices and the payments recorded on them."
      />
      <InvoicesToolbar filters={filters} />

      <p className="text-muted-foreground text-sm" data-testid="invoices-count" aria-live="polite">
        {total} {total === 1 ? "invoice" : "invoices"}
      </p>

      {rows.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No invoices match these filters"
          description="Invoices appear here once an order is paid at checkout."
          action={
            <Button asChild variant="outline">
              <Link href="/invoices?range=all">Show all invoices</Link>
            </Button>
          }
        />
      ) : (
        <div className="bg-card overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead className="hidden sm:table-cell">Order</TableHead>
                <TableHead className="hidden md:table-cell">Issued</TableHead>
                <TableHead className="hidden lg:table-cell">Paid by</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Download</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((invoice) => (
                <TableRow
                  key={invoice.id}
                  data-testid="invoice-row"
                  aria-label={`Invoice ${invoice.invoiceNumber}`}
                >
                  <TableCell>
                    <Link
                      href={`/invoices/${invoice.id}`}
                      className="text-primary font-mono font-medium hover:underline"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                    {invoice.status === "void" ? (
                      <Badge variant="destructive" className="ml-2">
                        Void
                      </Badge>
                    ) : null}
                    <p className="text-muted-foreground text-xs sm:hidden">
                      Order #{invoice.orderNumber}
                    </p>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Link href={`/orders/${invoice.orderId}`} className="font-mono hover:underline">
                      #{invoice.orderNumber}
                    </Link>
                    {invoice.orderType ? (
                      <span className="text-muted-foreground block text-xs">
                        {ORDER_TYPE_LABEL[invoice.orderType]}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {formatDateTime(invoice.issuedAt, restaurant.timezone)}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {invoice.methods.length
                      ? invoice.methods
                          .map((m) => PAYMENT_METHOD_LABEL[m as PaymentMethod] ?? m)
                          .join(" + ")
                      : "No payment due"}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(invoice.total, restaurant.currency)}
                  </TableCell>
                  <TableCell className="pr-3 text-right">
                    <Button asChild variant="ghost" size="icon" className="size-10">
                      <a
                        href={`/api/invoices/${invoice.id}/pdf`}
                        download
                        aria-label={`Download ${invoice.invoiceNumber} as PDF`}
                      >
                        <Download className="size-4" aria-hidden />
                      </a>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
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
                <Link href={invoicesHref(filters, { page: filters.page - 1 })}>
                  <ChevronLeft className="size-4" aria-hidden />
                  Previous
                </Link>
              </Button>
            ) : null}
            {filters.page < pages ? (
              <Button asChild variant="outline" className="h-10">
                <Link href={invoicesHref(filters, { page: filters.page + 1 })}>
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
