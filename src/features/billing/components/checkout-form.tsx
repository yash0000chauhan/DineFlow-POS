"use client";

import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ORDER_TYPE_LABEL, type OrderType } from "@/features/orders/schemas";
import { formatMoney } from "@/lib/money";

import { settleOrder, type SettleResult } from "../actions";
import { buildPayments, computeCheckout, type DiscountMode, type PaymentRow } from "../checkout";
import { discountLabel, formatRate, taxRows } from "../invoice-model";
import { PAYMENT_METHODS, type PaymentMethod } from "../schemas";
import { CheckoutSuccess } from "./checkout-success";
import { PaymentFields } from "./payment-fields";

export type CheckoutOrder = {
  id: string;
  number: number;
  type: OrderType;
  tableLabel: string | null;
  guests: number | null;
  customerName: string | null;
  lines: { id: string; name: string; quantity: number; unitPrice: number; notes: string | null }[];
};

type Props = {
  order: CheckoutOrder;
  currency: string;
  taxRateBps: number;
  serviceChargeBps: number;
  gstin: string | null;
};

let rowSeq = 0;
const newRow = (method: PaymentMethod): PaymentRow => ({
  key: `row-${++rowSeq}`,
  method,
  amount: "",
  received: "",
  reference: "",
});

export function CheckoutForm({ order, currency, taxRateBps, serviceChargeBps, gstin }: Props) {
  const router = useRouter();
  const money = (minor: number) => formatMoney(minor, currency);
  const requestId = useRef<string>(crypto.randomUUID());
  const [pending, startTransition] = useTransition();
  const [discountMode, setDiscountMode] = useState<DiscountMode>("none");
  const [discountValue, setDiscountValue] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [split, setSplit] = useState(false);
  const [rows, setRows] = useState<PaymentRow[]>(() => [newRow("cash")]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ result: SettleResult; methods: PaymentMethod[] } | null>(
    null,
  );

  const { discount, discountError, totals } = useMemo(
    () =>
      computeCheckout(order.lines, { taxRateBps, serviceChargeBps }, discountMode, discountValue),
    [order.lines, taxRateBps, serviceChargeBps, discountMode, discountValue],
  );
  const preview = buildPayments(rows, totals.total, split);
  const discounted = totals.discount > 0;

  if (success) {
    return (
      <CheckoutSuccess result={success.result} methods={success.methods} currency={currency} />
    );
  }

  function updateRow(index: number, patch: Partial<PaymentRow>) {
    setRows((current) => current.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    setErrors({});
  }

  function setSplitMode(next: boolean) {
    setErrors({});
    if (next) {
      const first = rows[0]!.method;
      const second = PAYMENT_METHODS.find((m) => m !== first)!;
      setRows([{ ...rows[0]!, amount: "", received: "" }, newRow(second)]);
    } else {
      setRows([{ ...rows[0]!, amount: "" }]);
    }
    setSplit(next);
  }

  function submit() {
    const nextErrors: Record<string, string> = {};
    if (discountError) nextErrors.discount = discountError;
    if (discounted && discountReason.trim().length < 3) {
      nextErrors.discountReason = "Add a short reason for the discount";
    }
    const { payments, errors: paymentErrors } = buildPayments(rows, totals.total, split);
    Object.assign(nextErrors, paymentErrors);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError("Please check the highlighted fields.");
      return;
    }
    setFormError(null);

    startTransition(async () => {
      try {
        const result = await settleOrder({
          orderId: order.id,
          requestId: requestId.current,
          discount: discounted ? discount : null,
          discountReason: discounted ? discountReason.trim() : "",
          payments,
        });
        if (!result.ok) {
          const fieldErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(result.fieldErrors ?? {})) {
            if (key !== "form" && messages[0]) fieldErrors[key] = messages[0];
          }
          setErrors(fieldErrors);
          setFormError(result.error);
          toast.error(result.error);
          if (result.fieldErrors?.form?.[0] === "order_settled") router.refresh();
          return;
        }
        toast.success(`Payment recorded · ${result.data.invoiceNumber}`);
        setSuccess({ result: result.data, methods: payments.map((p) => p.method) });
      } catch (error) {
        console.error("Checkout request failed", error);
        const message =
          "Couldn't reach the server. Your entries are kept — try again. Retrying won't record the payment twice.";
        setFormError(message);
        toast.error(message);
      }
    });
  }

  return (
    <form
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) submit();
      }}
      noValidate
    >
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Order summary</CardTitle>
          <p className="text-muted-foreground text-sm">
            {ORDER_TYPE_LABEL[order.type]}
            {order.tableLabel ? ` · Table ${order.tableLabel}` : ""}
            {order.guests ? ` · ${order.guests} guests` : ""}
            {order.customerName ? ` · ${order.customerName}` : ""}
          </p>
        </CardHeader>
        <CardContent className="px-0">
          <ul className="divide-y" aria-label="Items">
            {order.lines.map((line) => (
              <li
                key={line.id}
                className="flex items-start justify-between gap-4 px-4 py-3 sm:px-6"
                data-testid="checkout-line"
              >
                <div className="min-w-0">
                  <p className="font-medium">{line.name}</p>
                  <p className="text-muted-foreground text-sm tabular-nums">
                    {line.quantity} × {money(line.unitPrice)}
                  </p>
                  {line.notes ? (
                    <p className="text-muted-foreground text-xs">{line.notes}</p>
                  ) : null}
                </div>
                <p className="shrink-0 font-medium tabular-nums">
                  {money(line.quantity * line.unitPrice)}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="h-fit lg:sticky lg:top-20">
        <CardHeader>
          <CardTitle>Payment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label id="discount-label">Discount</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              value={discountMode}
              onValueChange={(v) => {
                if (!v) return;
                setDiscountMode(v as DiscountMode);
                setDiscountValue("");
                setErrors({});
              }}
              aria-labelledby="discount-label"
              disabled={pending}
              className="grid w-full grid-cols-3"
            >
              <ToggleGroupItem value="none" className="h-10">
                None
              </ToggleGroupItem>
              <ToggleGroupItem value="percent" className="h-10">
                Percent
              </ToggleGroupItem>
              <ToggleGroupItem value="flat" className="h-10">
                Amount
              </ToggleGroupItem>
            </ToggleGroup>
            {discountMode !== "none" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Field data-invalid={Boolean(errors.discount || discountError)}>
                  <FieldLabel htmlFor="discount-value">
                    {discountMode === "percent" ? "Discount (%)" : "Discount (₹)"}
                  </FieldLabel>
                  <Input
                    id="discount-value"
                    inputMode="decimal"
                    autoComplete="off"
                    className="h-11 tabular-nums"
                    value={discountValue}
                    onChange={(e) => {
                      setDiscountValue(e.target.value);
                      setErrors({});
                    }}
                    aria-invalid={Boolean(errors.discount || discountError)}
                    disabled={pending}
                  />
                  <FieldError>{errors.discount ?? discountError}</FieldError>
                </Field>
                <Field data-invalid={Boolean(errors.discountReason)}>
                  <FieldLabel htmlFor="discount-reason">Reason</FieldLabel>
                  <Input
                    id="discount-reason"
                    maxLength={120}
                    placeholder="e.g. Regular guest"
                    className="h-11"
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    aria-invalid={Boolean(errors.discountReason)}
                    disabled={pending}
                  />
                  <FieldError>{errors.discountReason}</FieldError>
                </Field>
              </div>
            ) : null}
          </div>

          <dl className="space-y-1.5 border-t pt-4 text-sm" data-testid="checkout-totals">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{money(totals.subtotal)}</dd>
            </div>
            {discounted ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {discountLabel(
                    discount && discount.type === "percent" ? { ...discount, reason: null } : null,
                  )}
                </dt>
                <dd className="tabular-nums">−{money(totals.discount)}</dd>
              </div>
            ) : null}
            {serviceChargeBps > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  Service charge ({formatRate(serviceChargeBps)})
                </dt>
                <dd className="tabular-nums">{money(totals.serviceCharge)}</dd>
              </div>
            ) : null}
            {taxRows(totals.tax, taxRateBps, gstin).map((row) => (
              <div key={row.label} className="flex justify-between">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="tabular-nums">{money(row.amount)}</dd>
              </div>
            ))}
          </dl>
          <div className="bg-accent flex items-end justify-between rounded-xl px-4 py-3">
            <span className="text-sm font-medium">Amount payable</span>
            <span className="text-3xl font-bold tabular-nums" data-testid="amount-payable">
              {money(totals.total)}
            </span>
          </div>

          {totals.total > 0 ? (
            <PaymentFields
              rows={rows}
              split={split}
              total={totals.total}
              remaining={preview.remaining}
              currency={currency}
              errors={errors}
              disabled={pending}
              onChange={updateRow}
              onSplit={setSplitMode}
              onAdd={() => {
                const used = new Set(rows.map((r) => r.method));
                const next = PAYMENT_METHODS.find((m) => !used.has(m));
                if (next) setRows([...rows, newRow(next)]);
              }}
              onRemove={(index) => setRows(rows.filter((_, i) => i !== index))}
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              Nothing to collect — the invoice will be issued with no payment due.
            </p>
          )}
          {errors.payments ? (
            <p className="text-destructive text-sm" role="alert">
              {errors.payments}
            </p>
          ) : null}

          {formError ? (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" aria-hidden />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <Button type="submit" className="h-14 w-full text-base" disabled={pending}>
            {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {pending ? "Recording payment…" : `Confirm payment · ${money(totals.total)}`}
          </Button>
          <p className="text-muted-foreground flex items-start gap-2 text-xs">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            DineFlow records payments taken at the counter. It does not charge cards or UPI.
          </p>
        </CardContent>
      </Card>
    </form>
  );
}
