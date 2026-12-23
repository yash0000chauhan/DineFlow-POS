"use client";

import { CircleCheck, Download, Eye, Printer, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";

import type { SettleResult } from "../actions";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../schemas";

export function CheckoutSuccess({
  result,
  methods,
  currency,
}: {
  result: SettleResult;
  methods: PaymentMethod[];
  currency: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <Card className="mx-auto max-w-lg" data-testid="checkout-success">
      <CardContent className="space-y-6 p-6 text-center sm:p-8">
        <CircleCheck className="text-success mx-auto size-14" aria-hidden />
        <div className="space-y-1">
          <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
            Payment recorded
          </h2>
          <p className="text-muted-foreground text-sm">
            Invoice{" "}
            <span className="text-foreground font-mono font-medium">{result.invoiceNumber}</span>{" "}
            was issued and the order is closed.
          </p>
        </div>
        <dl className="bg-muted/50 space-y-2 rounded-xl p-4 text-left text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Amount paid</dt>
            <dd className="text-lg font-semibold tabular-nums" data-testid="paid-amount">
              {formatMoney(result.total, currency)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Payment method</dt>
            <dd>
              {methods.length
                ? methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(" + ")
                : "No payment due"}
            </dd>
          </div>
          {result.change > 0 ? (
            <div className="text-success flex justify-between font-semibold">
              <dt>Change to return</dt>
              <dd className="tabular-nums">{formatMoney(result.change, currency)}</dd>
            </div>
          ) : null}
        </dl>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild className="h-11">
            <a
              href={`/api/invoices/${result.invoiceId}/pdf`}
              download={`${result.invoiceNumber}.pdf`}
            >
              <Download className="size-4" aria-hidden />
              Download invoice
            </a>
          </Button>
          <Button asChild variant="outline" className="h-11">
            <Link href={`/invoices/${result.invoiceId}?print=1`}>
              <Printer className="size-4" aria-hidden />
              Print receipt
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11">
            <Link href={`/invoices/${result.invoiceId}`}>
              <Eye className="size-4" aria-hidden />
              View invoice
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11">
            <Link href="/pos">
              <ShoppingCart className="size-4" aria-hidden />
              Return to POS
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
