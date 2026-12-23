import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  Receipt,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AccessDenied } from "@/components/shared/access-denied";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/features/billing/schemas";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { PaymentChart } from "@/features/dashboard/components/payment-chart";
import { TrendChart } from "@/features/dashboard/components/trend-chart";
import { formatFullDateTime } from "@/features/orders/format";
import { ORDER_TYPE_LABEL, type OrderType } from "@/features/orders/schemas";
import { getSalesReport, listReportInvoices } from "@/features/reports/queries";
import {
  formatRangeLabel,
  REPORT_PAGE_SIZE,
  REPORT_PRESETS,
  reportFilterSchema,
  reportHref,
  resolveRange,
} from "@/features/reports/schemas";
import { getRestaurant } from "@/features/restaurant/queries";
import { can } from "@/lib/auth/permissions";
import { requireAppContext } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { membership } = await requireAppContext();
  if (!can(membership.role, "reports:view")) return <AccessDenied role={membership.role} />;

  const params = await searchParams;
  const filter = reportFilterSchema.parse({
    preset: params.preset,
    from: params.from,
    to: params.to,
    page: params.page,
  });
  const restaurant = await getRestaurant(membership.restaurantId);
  const range = resolveRange(filter, new Date(), restaurant.timezone);
  const money = (minor: number) => formatMoney(minor, restaurant.currency);

  const presets = (
    <nav aria-label="Report period" className="flex flex-wrap gap-2">
      {REPORT_PRESETS.map((p) => {
        const active = range.preset === p.key;
        return (
          <Button
            key={p.key}
            asChild
            variant="outline"
            className={cn("h-10", active && "border-primary bg-accent text-primary")}
          >
            <Link
              href={reportHref(
                p.key === "custom"
                  ? { preset: "custom", from: range.from, to: range.to }
                  : { preset: p.key },
              )}
              aria-current={active ? "page" : undefined}
            >
              {p.label}
            </Link>
          </Button>
        );
      })}
    </nav>
  );

  const customForm =
    range.preset === "custom" ? (
      <form
        action="/reports"
        className="bg-card flex flex-wrap items-end gap-3 rounded-xl border p-4"
      >
        <input type="hidden" name="preset" value="custom" />
        <div className="space-y-1.5">
          <Label htmlFor="report-from">From</Label>
          <Input
            id="report-from"
            name="from"
            type="date"
            defaultValue={range.from}
            required
            className="h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-to">To</Label>
          <Input
            id="report-to"
            name="to"
            type="date"
            defaultValue={range.to}
            required
            className="h-10"
          />
        </div>
        <Button type="submit" className="h-10">
          Show report
        </Button>
        {!range.ok ? (
          <p className="text-destructive w-full text-sm" role="alert">
            {range.error}
          </p>
        ) : null}
      </form>
    ) : null;

  const header = (
    <PageHeader
      title="Sales reports"
      description="Billed sales, tax and payments from issued invoices."
      actions={
        range.ok ? (
          <Button asChild variant="outline" className="h-10">
            <a href={`/api/reports/sales?from=${range.from}&to=${range.to}`} download>
              <Download className="size-4" aria-hidden />
              Export CSV
            </a>
          </Button>
        ) : null
      }
    />
  );

  if (!range.ok) {
    return (
      <div className="space-y-6">
        {header}
        {presets}
        {customForm}
      </div>
    );
  }

  const report = await getSalesReport(membership.restaurantId, range.from, range.to);
  const { rows, total } = await listReportInvoices(
    membership.restaurantId,
    report.range.start,
    report.range.end,
    filter.page,
  );
  const pages = Math.max(1, Math.ceil(total / REPORT_PAGE_SIZE));
  const s = report.summary;
  const label = formatRangeLabel(range.from, range.to);

  return (
    <div className="space-y-6">
      {header}
      {presets}
      {customForm}
      <p className="text-muted-foreground text-sm" data-testid="report-range">
        {label} · {report.range.timezone} · {s.invoice_count}{" "}
        {s.invoice_count === 1 ? "invoice" : "invoices"}
      </p>

      {s.invoice_count === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No sales in this period"
          description="Sales appear here once bills are settled. Try a longer period."
          action={
            range.preset !== "30d" ? (
              <Button asChild variant="outline">
                <Link href="/reports">Show last 30 days</Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total billed"
              value={money(s.total_billed)}
              detail="Incl. tax and service charge"
              icon={IndianRupee}
              testId="report-total"
            />
            <KpiCard
              label="Net sales"
              value={money(s.net_sales)}
              detail="After discounts, before tax"
              icon={Wallet}
              testId="report-net"
            />
            <KpiCard
              label="Completed orders"
              value={String(s.invoice_count)}
              detail="Orders with an issued invoice"
              icon={ShoppingBag}
              testId="report-orders"
            />
            <KpiCard
              label="Average bill"
              value={money(s.average_bill)}
              detail="Total billed ÷ orders"
              icon={Receipt}
              testId="report-average"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Sales trend</CardTitle>
                <CardDescription>
                  Total billed {report.range.bucket === "hour" ? "by hour" : "by day"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TrendChart
                  points={report.trend.map((t) => ({
                    bucket: t.bucket,
                    revenue: t.total,
                    orders: t.invoices,
                  }))}
                  unit={report.range.bucket}
                  metric="revenue"
                  currency={restaurant.currency}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>How the total is made up</CardTitle>
                <CardDescription>From issued invoices</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm" data-testid="report-breakdown">
                  {(
                    [
                      ["Gross sales", s.gross_sales, false],
                      ["Discounts", -s.discounts, false],
                      ["Net sales", s.net_sales, true],
                      ["Service charge", s.service_charge, false],
                      ["Tax collected", s.tax, false],
                      ["Total billed", s.total_billed, true],
                    ] as const
                  ).map(([name, amount, strong]) => (
                    <div
                      key={name}
                      className={cn(
                        "flex justify-between gap-4",
                        strong && "border-t pt-2 font-semibold",
                      )}
                    >
                      <dt className={strong ? undefined : "text-muted-foreground"}>{name}</dt>
                      <dd className="tabular-nums">
                        {amount < 0 ? `−${money(-amount)}` : money(amount)}
                      </dd>
                    </div>
                  ))}
                  <div className="bg-accent -mx-2 flex justify-between gap-4 rounded-lg px-2 py-2">
                    <dt>Payments collected</dt>
                    <dd className="font-semibold tabular-nums">{money(s.collected)}</dd>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {s.collected === s.total_billed
                      ? "Payments match the billed total."
                      : `Payments differ from the billed total by ${money(Math.abs(s.total_billed - s.collected))}.`}
                  </p>
                </dl>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Payment methods</CardTitle>
                <CardDescription>Amounts recorded per method</CardDescription>
              </CardHeader>
              <CardContent>
                <PaymentChart
                  methods={report.payment_methods.map((m) => ({
                    method: m.method,
                    amount: m.amount,
                    count: m.payments,
                  }))}
                  currency={restaurant.currency}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Order types</CardTitle>
                <CardDescription>Billed total per order type</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3" data-testid="report-order-types">
                  {report.order_types.map((t) => (
                    <li key={t.type} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{ORDER_TYPE_LABEL[t.type]}</span>
                        <span className="tabular-nums">{money(t.total)}</span>
                      </div>
                      <div className="bg-muted h-2 overflow-hidden rounded-full">
                        <div
                          className="bg-primary h-full rounded-full"
                          style={{ width: `${Math.round((t.total / s.total_billed) * 100)}%` }}
                        />
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {t.invoices} {t.invoices === 1 ? "order" : "orders"}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Best sellers</CardTitle>
                <CardDescription>By quantity billed</CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="space-y-2 text-sm" data-testid="report-top-items">
                  {report.top_items.map((item, i) => (
                    <li key={item.name} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0">
                        <span className="text-muted-foreground mr-2 tabular-nums">{i + 1}.</span>
                        {item.name}
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        {item.quantity} · {money(item.revenue)}
                      </span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Transactions</CardTitle>
              <CardDescription>
                {total} {total === 1 ? "invoice" : "invoices"} in this period, newest first
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4 sm:pl-6">Invoice</TableHead>
                    <TableHead className="hidden md:table-cell">Issued</TableHead>
                    <TableHead className="hidden sm:table-cell">Order</TableHead>
                    <TableHead className="hidden lg:table-cell">Paid by</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">Tax</TableHead>
                    <TableHead className="pr-4 text-right sm:pr-6">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id} data-testid="report-row">
                      <TableCell className="pl-4 sm:pl-6">
                        <Link
                          href={`/invoices/${row.id}`}
                          className="text-primary font-mono font-medium hover:underline"
                        >
                          {row.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {formatFullDateTime(row.issuedAt, restaurant.timezone)}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        #{row.orderNumber}
                        <span className="text-muted-foreground block text-xs">
                          {row.orderType ? ORDER_TYPE_LABEL[row.orderType as OrderType] : ""}
                          {row.table ? ` · Table ${row.table}` : ""}
                        </span>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {[...new Set(row.payments.map((p) => p.method))]
                          .map((m) => PAYMENT_METHOD_LABEL[m as PaymentMethod] ?? m)
                          .join(" + ") || "No payment due"}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">
                        {money(row.tax)}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-medium tabular-nums sm:pr-6">
                        {money(row.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {pages > 1 ? (
            <nav aria-label="Pagination" className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground text-sm">
                Page {filter.page} of {pages}
              </p>
              <div className="flex gap-2">
                {filter.page > 1 ? (
                  <Button asChild variant="outline" className="h-10">
                    <Link href={reportHref(range, filter.page - 1)}>
                      <ChevronLeft className="size-4" aria-hidden />
                      Previous
                    </Link>
                  </Button>
                ) : null}
                {filter.page < pages ? (
                  <Button asChild variant="outline" className="h-10">
                    <Link href={reportHref(range, filter.page + 1)}>
                      Next
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </Button>
                ) : null}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
