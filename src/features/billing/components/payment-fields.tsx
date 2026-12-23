"use client";

import { Banknote, CreditCard, Plus, Smartphone, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatMoney, minorToInput, parseMajorToMinor } from "@/lib/money";

import { cashSuggestions, type PaymentRow } from "../checkout";
import {
  MAX_PAYMENTS,
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
  type PaymentMethod,
} from "../schemas";

const ICON = { cash: Banknote, upi: Smartphone, card: CreditCard } as const;

type Props = {
  rows: PaymentRow[];
  split: boolean;
  total: number;
  remaining: number;
  currency: string;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (index: number, patch: Partial<PaymentRow>) => void;
  onSplit: (split: boolean) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
};

export function PaymentFields(props: Props) {
  const { rows, split, total, currency, errors, disabled, onChange } = props;
  const money = (minor: number) => formatMoney(minor, currency);

  if (!split) {
    const row = rows[0]!;
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <Label id="method-label">Payment method</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={row.method}
            onValueChange={(v) => v && onChange(0, { method: v as PaymentMethod })}
            aria-labelledby="method-label"
            disabled={disabled}
            className="grid w-full grid-cols-3"
          >
            {PAYMENT_METHODS.map((m) => {
              const Icon = ICON[m];
              return (
                <ToggleGroupItem key={m} value={m} className="h-14 flex-col gap-1 text-sm">
                  <Icon className="size-5" aria-hidden />
                  {PAYMENT_METHOD_LABEL[m]}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </div>
        <RowDetails index={0} row={row} amount={total} {...props} />
        <Button
          type="button"
          variant="link"
          className="h-auto px-0"
          disabled={disabled}
          onClick={() => props.onSplit(true)}
        >
          Split between methods
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Split payment</p>
        <Button
          type="button"
          variant="link"
          className="h-auto px-0"
          disabled={disabled}
          onClick={() => props.onSplit(false)}
        >
          Use one method
        </Button>
      </div>
      {rows.map((row, i) => {
        const used = new Set(rows.filter((_, j) => j !== i).map((r) => r.method));
        const amount = parseMajorToMinor(row.amount);
        return (
          <fieldset
            key={row.key}
            className="space-y-3 rounded-lg border p-3"
            aria-label={`Payment ${i + 1}`}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
              <Field>
                <FieldLabel htmlFor={`pay-${row.key}-method`}>Method</FieldLabel>
                <Select
                  value={row.method}
                  onValueChange={(v) => onChange(i, { method: v as PaymentMethod })}
                  disabled={disabled}
                >
                  <SelectTrigger
                    id={`pay-${row.key}-method`}
                    className="w-full data-[size=default]:h-11"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m} disabled={used.has(m)}>
                        {PAYMENT_METHOD_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field data-invalid={Boolean(errors[`payments.${i}.amount`])}>
                <FieldLabel htmlFor={`pay-${row.key}-amount`}>Amount (₹)</FieldLabel>
                <Input
                  id={`pay-${row.key}-amount`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="h-11 tabular-nums"
                  value={row.amount}
                  onChange={(e) => onChange(i, { amount: e.target.value })}
                  aria-invalid={Boolean(errors[`payments.${i}.amount`])}
                  disabled={disabled}
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Remove ${PAYMENT_METHOD_LABEL[row.method]} payment`}
                disabled={disabled || rows.length <= 2}
                onClick={() => props.onRemove(i)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
            <FieldError>{errors[`payments.${i}.amount`]}</FieldError>
            <RowDetails index={i} row={row} amount={amount ?? 0} {...props} />
          </fieldset>
        );
      })}
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10"
          disabled={disabled || rows.length >= MAX_PAYMENTS}
          onClick={props.onAdd}
        >
          <Plus className="size-4" aria-hidden />
          Add method
        </Button>
        <p
          className={
            props.remaining === 0 ? "text-success text-sm font-medium" : "text-sm font-medium"
          }
          data-testid="split-remaining"
          aria-live="polite"
        >
          {props.remaining === 0
            ? "Fully covered"
            : props.remaining > 0
              ? `Remaining ${money(props.remaining)}`
              : `Over by ${money(-props.remaining)}`}
        </p>
      </div>
      {props.remaining > 0 && rows.some((r) => !r.amount.trim()) ? (
        <Button
          type="button"
          variant="ghost"
          className="h-9 px-2"
          disabled={disabled}
          onClick={() => {
            const index = rows.findIndex((r) => !r.amount.trim());
            onChange(index, { amount: minorToInput(props.remaining) });
          }}
        >
          Fill remaining amount
        </Button>
      ) : null}
    </div>
  );
}

function RowDetails({
  index,
  row,
  amount,
  currency,
  errors,
  disabled,
  onChange,
}: Props & { index: number; row: PaymentRow; amount: number }) {
  const money = (minor: number) => formatMoney(minor, currency);
  if (row.method === "cash") {
    const received = parseMajorToMinor(row.received);
    const change = received !== null && amount > 0 && received >= amount ? received - amount : null;
    const error = errors[`payments.${index}.tendered`];
    return (
      <div className="space-y-2">
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor={`pay-${row.key}-received`}>Cash received (₹)</FieldLabel>
          <Input
            id={`pay-${row.key}-received`}
            inputMode="decimal"
            autoComplete="off"
            placeholder={amount > 0 ? minorToInput(amount) : ""}
            className="h-11 tabular-nums"
            value={row.received}
            onChange={(e) => onChange(index, { received: e.target.value })}
            aria-invalid={Boolean(error)}
            disabled={disabled}
          />
          <FieldDescription>Leave empty if the exact amount was paid.</FieldDescription>
          <FieldError>{error}</FieldError>
        </Field>
        {amount > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label="Quick cash amounts">
            {cashSuggestions(amount).map((value) => (
              <Button
                key={value}
                type="button"
                variant="secondary"
                className="h-10"
                disabled={disabled}
                onClick={() => onChange(index, { received: minorToInput(value) })}
              >
                {value === amount ? "Exact" : money(value)}
              </Button>
            ))}
          </div>
        ) : null}
        {change !== null ? (
          <p
            className="bg-success/10 text-success flex justify-between rounded-lg px-3 py-2 text-sm font-semibold"
            data-testid="change-due"
          >
            <span>Change to return</span>
            <span className="tabular-nums">{money(change)}</span>
          </p>
        ) : null}
      </div>
    );
  }
  const error = errors[`payments.${index}.reference`];
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={`pay-${row.key}-reference`}>
        {row.method === "upi" ? "UPI transaction ID (optional)" : "Card approval code (optional)"}
      </FieldLabel>
      <Input
        id={`pay-${row.key}-reference`}
        autoComplete="off"
        maxLength={40}
        className="h-11"
        value={row.reference}
        onChange={(e) => onChange(index, { reference: e.target.value })}
        aria-invalid={Boolean(error)}
        disabled={disabled}
      />
      <FieldDescription>
        {row.method === "card"
          ? "Never enter the card number, CVV or PIN."
          : "Never ask for the customer's UPI PIN."}
      </FieldDescription>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
