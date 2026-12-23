import { Badge } from "@/components/ui/badge";
import { formatFullDateTime } from "@/features/orders/format";
import { ORDER_TYPE_LABEL } from "@/features/orders/schemas";
import { formatMoney } from "@/lib/money";

import { discountLabel, formatRate, type InvoiceView, taxRows } from "../invoice-model";
import { PAYMENT_METHOD_LABEL } from "../schemas";

function totalsOf(invoice: InvoiceView): [string, number][] {
  const rows: [string, number][] = [["Subtotal", invoice.subtotal]];
  if (invoice.discount > 0) rows.push([discountLabel(invoice.discountDetail), -invoice.discount]);
  if (invoice.serviceCharge > 0 || invoice.serviceChargeBps > 0) {
    rows.push([`Service charge (${formatRate(invoice.serviceChargeBps)})`, invoice.serviceCharge]);
  }
  for (const row of taxRows(invoice.tax, invoice.taxRateBps, invoice.restaurant.gstin)) {
    rows.push([row.label, row.amount]);
  }
  return rows;
}

function people(invoice: InvoiceView): [string, string][] {
  const rows: [string, string][] = [];
  const customer = [invoice.order.customerName, invoice.order.customerPhone]
    .filter(Boolean)
    .join(" · ");
  if (customer) rows.push(["Customer", customer]);
  if (invoice.order.deliveryAddress) rows.push(["Deliver to", invoice.order.deliveryAddress]);
  if (invoice.order.guests) rows.push(["Guests", String(invoice.order.guests)]);
  if (invoice.order.staff) rows.push(["Order taken by", invoice.order.staff]);
  if (invoice.cashier) rows.push(["Cashier", invoice.cashier]);
  return rows;
}

/** On-screen invoice. Hidden when printing; the compact receipt prints instead. */
export function InvoiceDocument({ invoice }: { invoice: InvoiceView }) {
  const { restaurant } = invoice;
  const money = (minor: number) => formatMoney(minor, restaurant.currency);
  return (
    <article
      className="bg-card rounded-xl border shadow-sm print:hidden"
      aria-label={`Invoice ${invoice.invoiceNumber}`}
      data-testid="invoice-document"
    >
      <div className="bg-primary h-1.5 rounded-t-xl" aria-hidden />
      <div className="space-y-6 p-5 sm:p-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="text-primary text-xs font-semibold tracking-widest">DINEFLOW POS</p>
            <h2 className="text-xl font-semibold tracking-tight">{restaurant.name}</h2>
            <div className="text-muted-foreground space-y-0.5 text-sm">
              {restaurant.legalName ? <p>{restaurant.legalName}</p> : null}
              {restaurant.address ? <p>{restaurant.address}</p> : null}
              {restaurant.phone || restaurant.email ? (
                <p>{[restaurant.phone, restaurant.email].filter(Boolean).join(" · ")}</p>
              ) : null}
              {restaurant.gstin ? <p>GSTIN: {restaurant.gstin}</p> : null}
            </div>
          </div>
          <dl className="grid shrink-0 grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm sm:text-right">
            <dt className="text-muted-foreground">Invoice no.</dt>
            <dd className="font-mono font-semibold" data-testid="invoice-number">
              {invoice.invoiceNumber}
            </dd>
            <dt className="text-muted-foreground">Date</dt>
            <dd>{formatFullDateTime(invoice.issuedAt, restaurant.timeZone)}</dd>
            <dt className="text-muted-foreground">Order no.</dt>
            <dd className="font-mono">#{invoice.order.number}</dd>
            <dt className="text-muted-foreground">Order type</dt>
            <dd>
              {ORDER_TYPE_LABEL[invoice.order.type]}
              {invoice.order.table ? ` · Table ${invoice.order.table}` : ""}
            </dd>
          </dl>
        </header>

        {people(invoice).length ? (
          <dl className="grid gap-x-6 gap-y-1 border-t pt-4 text-sm sm:grid-cols-[auto_1fr]">
            {people(invoice).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mb-1 sm:mb-0">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        <div className="-mx-5 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="bg-accent text-muted-foreground text-xs uppercase">
                <th className="py-2 pr-2 pl-5 text-left font-medium sm:pl-3">Item</th>
                <th className="px-2 py-2 text-right font-medium">Qty</th>
                <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">Price</th>
                <th className="py-2 pr-5 pl-2 text-right font-medium sm:pr-3">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line, i) => (
                <tr key={i} className="border-b last:border-0" data-testid="invoice-line">
                  <td className="py-2.5 pr-2 pl-5 sm:pl-3">
                    <p className="font-medium">{line.name}</p>
                    {line.notes ? (
                      <p className="text-muted-foreground text-xs">{line.notes}</p>
                    ) : null}
                    <p className="text-muted-foreground text-xs sm:hidden">
                      {money(line.unitPrice)} each
                    </p>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{line.quantity}</td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums sm:table-cell">
                    {money(line.unitPrice)}
                  </td>
                  <td className="py-2.5 pr-5 pl-2 text-right tabular-nums sm:pr-3">
                    {money(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
          <div className="space-y-2 text-sm sm:max-w-xs">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">Payment</h3>
              {invoice.status === "void" ? (
                <Badge variant="destructive">Void</Badge>
              ) : (
                <Badge className="bg-success/15 text-success border-0">
                  {invoice.total === 0 ? "No payment due" : "Paid"}
                </Badge>
              )}
            </div>
            <ul className="space-y-1" data-testid="invoice-payments">
              {invoice.payments.map((p, i) => (
                <li key={i} className="flex justify-between gap-6">
                  <span>
                    {PAYMENT_METHOD_LABEL[p.method]}
                    {p.reference ? (
                      <span className="text-muted-foreground"> · Ref {p.reference}</span>
                    ) : null}
                  </span>
                  <span className="tabular-nums">{money(p.amount)}</span>
                </li>
              ))}
            </ul>
            {invoice.change > 0 ? (
              <p className="text-muted-foreground">Change returned: {money(invoice.change)}</p>
            ) : null}
            <p className="text-muted-foreground text-xs">
              Payment recorded by the restaurant. No online payment was processed by DineFlow.
            </p>
          </div>

          <dl className="w-full space-y-1.5 text-sm sm:w-72" data-testid="invoice-totals">
            {totalsOf(invoice).map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="tabular-nums">
                  {amount < 0 ? `−${money(-amount)}` : money(amount)}
                </dd>
              </div>
            ))}
            <div className="bg-accent -mx-3 flex justify-between gap-4 rounded-lg px-3 py-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums" data-testid="invoice-total">
                {money(invoice.total)}
              </dd>
            </div>
            {invoice.discountDetail?.reason ? (
              <p className="text-muted-foreground text-xs">
                Discount reason: {invoice.discountDetail.reason}
              </p>
            ) : null}
          </dl>
        </div>

        {invoice.status === "void" && invoice.voidReason ? (
          <p className="text-destructive text-sm">Voided: {invoice.voidReason}</p>
        ) : null}
        {restaurant.footer ? (
          <p className="text-muted-foreground border-t pt-4 text-center text-sm">
            {restaurant.footer}
          </p>
        ) : null}
      </div>
    </article>
  );
}

/** Compact thermal-style receipt; only rendered on paper. */
export function InvoiceReceipt({ invoice }: { invoice: InvoiceView }) {
  const { restaurant } = invoice;
  const money = (minor: number) => formatMoney(minor, restaurant.currency);
  const row = (label: string, value: string, strong = false) => (
    <div className={strong ? "flex justify-between font-bold" : "flex justify-between"}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
  return (
    <section
      className="hidden w-[72mm] font-mono text-[11px] leading-snug text-black print:block"
      aria-label="Printable receipt"
    >
      <div className="text-center">
        <p className="text-[13px] font-bold">{restaurant.name}</p>
        {restaurant.address ? <p>{restaurant.address}</p> : null}
        {restaurant.phone ? <p>{restaurant.phone}</p> : null}
        {restaurant.gstin ? <p>GSTIN: {restaurant.gstin}</p> : null}
      </div>
      <div className="my-1 border-t border-dashed border-black" />
      {row("Invoice", invoice.invoiceNumber)}
      {row("Date", formatFullDateTime(invoice.issuedAt, restaurant.timeZone))}
      {row(
        "Order",
        `#${invoice.order.number} ${ORDER_TYPE_LABEL[invoice.order.type]}${invoice.order.table ? ` · Table ${invoice.order.table}` : ""}`,
      )}
      {invoice.cashier ? row("Cashier", invoice.cashier) : null}
      <div className="my-1 border-t border-dashed border-black" />
      {invoice.lines.map((line, i) => (
        <div key={i} className="break-inside-avoid">
          <p>{line.name}</p>
          {row(`  ${line.quantity} x ${money(line.unitPrice)}`, money(line.lineTotal))}
        </div>
      ))}
      <div className="my-1 border-t border-dashed border-black" />
      {totalsOf(invoice).map(([label, amount]) =>
        row(label, amount < 0 ? `-${money(-amount)}` : money(amount)),
      )}
      {row("TOTAL", money(invoice.total), true)}
      <div className="my-1 border-t border-dashed border-black" />
      {invoice.payments.map((p, i) => (
        <div key={i}>{row(PAYMENT_METHOD_LABEL[p.method], money(p.amount))}</div>
      ))}
      {invoice.change > 0 ? row("Change", money(invoice.change)) : null}
      {invoice.status === "void" ? <p className="font-bold">VOID</p> : null}
      {restaurant.footer ? <p className="mt-2 text-center">{restaurant.footer}</p> : null}
      <p className="mt-1 text-center">Powered by DineFlow POS</p>
    </section>
  );
}
