"use client";

import {
  ChefHat,
  CreditCard,
  Loader2,
  Minus,
  PauseCircle,
  Plus,
  Save,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MenuImage } from "@/features/menu/components/menu-image";
import { VegMark } from "@/features/menu/components/veg-mark";
import type { OrderLine, PosTable } from "@/features/orders/queries";
import {
  MAX_QUANTITY,
  ORDER_TYPE_LABEL,
  ORDER_TYPES,
  type OrderType,
} from "@/features/orders/schemas";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { type CartLine, type Draft, estimateTotals, itemCount } from "../cart";

const KITCHEN_LABEL: Record<OrderLine["kitchenStatus"], string> = {
  pending: "Sent",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
};

export type CartErrors = Partial<
  Record<"tableId" | "customerName" | "customerPhone" | "deliveryAddress" | "guests", string>
>;

export function CartPanel({
  draft,
  sentLines,
  tables,
  currency,
  rates,
  pending,
  errors,
  onUpdate,
  onChange,
  onRemove,
  onNote,
  onClear,
  onSubmit,
  canCheckout,
}: {
  draft: Draft;
  sentLines: OrderLine[];
  tables: PosTable[];
  currency: string;
  rates: { taxRateBps: number; serviceChargeBps: number };
  pending: "save" | "hold" | "send" | "checkout" | null;
  errors: CartErrors;
  onUpdate: (patch: Partial<Draft>) => void;
  onChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onNote: (key: string, notes: string) => void;
  onClear: () => void;
  onSubmit: (action: "save" | "hold" | "send" | "checkout") => void;
  canCheckout: boolean;
}) {
  const existing = draft.orderId !== null;
  const activeSent = sentLines.filter((l) => l.kitchenStatus !== "cancelled");
  const totals = estimateTotals([...activeSent, ...draft.lines], rates);
  const busy = pending !== null;
  const hasNewLines = draft.lines.length > 0;
  const selectableTables = tables.filter((t) => t.activeOrderId === null || t.id === draft.tableId);

  return (
    <section aria-label="Current order" className="flex h-full min-h-0 flex-col">
      <header className="flex items-start justify-between gap-2 border-b p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">
            {existing ? `Order #${draft.orderNumber}` : "New order"}
          </h2>
          <p className="text-muted-foreground text-sm">
            {itemCount([...activeSent, ...draft.lines])} items
            {existing ? (
              <>
                {" · "}
                <Link href={`/orders/${draft.orderId}`} className="text-primary hover:underline">
                  View details
                </Link>
              </>
            ) : null}
          </p>
        </div>
        {hasNewLines ? (
          <Button variant="ghost" size="sm" className="h-9" onClick={onClear} disabled={busy}>
            <X className="size-4" aria-hidden />
            Clear
          </Button>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="space-y-2">
          <Label id="order-type-label">Order type</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            value={draft.type}
            onValueChange={(v) =>
              v &&
              onUpdate({ type: v as OrderType, tableId: v === "dine_in" ? draft.tableId : null })
            }
            aria-labelledby="order-type-label"
            disabled={existing}
            className="w-full"
          >
            {ORDER_TYPES.map((type) => (
              <ToggleGroupItem key={type} value={type} className="h-10 flex-1">
                {ORDER_TYPE_LABEL[type]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {draft.type === "dine_in" ? (
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pos-table">Table</Label>
              <Select
                value={draft.tableId ?? ""}
                onValueChange={(v) => onUpdate({ tableId: v })}
                disabled={existing}
              >
                <SelectTrigger
                  id="pos-table"
                  className="h-10 w-full"
                  aria-invalid={Boolean(errors.tableId)}
                >
                  <SelectValue placeholder="Choose a table" />
                </SelectTrigger>
                <SelectContent>
                  {selectableTables.length === 0 ? (
                    <div className="text-muted-foreground px-2 py-1.5 text-sm">
                      All tables are occupied
                    </div>
                  ) : (
                    selectableTables.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label} · {t.area} · {t.capacity} seats
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {errors.tableId ? (
                <p role="alert" className="text-destructive text-xs">
                  {errors.tableId}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pos-guests">Guests</Label>
              <Input
                id="pos-guests"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                className="h-10"
                value={draft.guests ?? ""}
                onChange={(e) =>
                  onUpdate({ guests: e.target.value === "" ? null : Number(e.target.value) })
                }
                aria-invalid={Boolean(errors.guests)}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <CustomerField
                id="pos-customer-name"
                label={draft.type === "delivery" ? "Customer name" : "Customer name (optional)"}
                value={draft.customerName}
                error={errors.customerName}
                disabled={existing}
                autoComplete="name"
                onChange={(v) => onUpdate({ customerName: v })}
              />
              <CustomerField
                id="pos-customer-phone"
                label={draft.type === "delivery" ? "Phone" : "Phone (optional)"}
                value={draft.customerPhone}
                error={errors.customerPhone}
                disabled={existing}
                type="tel"
                autoComplete="tel"
                onChange={(v) => onUpdate({ customerPhone: v })}
              />
            </div>
            {draft.type === "delivery" ? (
              <div className="space-y-1.5">
                <Label htmlFor="pos-address">Delivery address</Label>
                <Textarea
                  id="pos-address"
                  rows={2}
                  value={draft.deliveryAddress}
                  disabled={existing}
                  onChange={(e) => onUpdate({ deliveryAddress: e.target.value })}
                  aria-invalid={Boolean(errors.deliveryAddress)}
                />
                {errors.deliveryAddress ? (
                  <p role="alert" className="text-destructive text-xs">
                    {errors.deliveryAddress}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {activeSent.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              In the kitchen
            </h3>
            <ul className="bg-muted/30 divide-y rounded-lg border" data-testid="sent-lines">
              {activeSent.map((line) => (
                <li
                  key={line.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {line.quantity} × {line.name}
                    </span>
                    {line.notes ? (
                      <span className="text-muted-foreground block truncate text-xs">
                        {line.notes}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge variant="secondary">
                      {KITCHEN_LABEL[line.kitchenStatus]}
                      {line.kotNumber ? ` · KOT ${line.kotNumber}` : ""}
                    </Badge>
                    <span className="tabular-nums">
                      {formatMoney(line.unitPrice * line.quantity, currency)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2">
          {existing && activeSent.length > 0 ? (
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              New items
            </h3>
          ) : null}
          {draft.lines.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-sm">
              Tap a dish to add it to the order.
            </p>
          ) : (
            <ul className="space-y-2" data-testid="cart-lines">
              {draft.lines.map((line) => (
                <CartLineRow
                  key={line.key}
                  line={line}
                  currency={currency}
                  disabled={busy}
                  onChange={onChange}
                  onRemove={onRemove}
                  onNote={onNote}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <footer className="bg-card space-y-3 border-t p-4">
        <dl className="space-y-1 text-sm" data-testid="cart-totals">
          <TotalRow label="Subtotal" value={formatMoney(totals.subtotal, currency)} />
          {rates.serviceChargeBps > 0 ? (
            <TotalRow
              label={`Service charge (${rates.serviceChargeBps / 100}%)`}
              value={formatMoney(totals.serviceCharge, currency)}
            />
          ) : null}
          <TotalRow
            label={`Tax (${rates.taxRateBps / 100}%)`}
            value={formatMoney(totals.tax, currency)}
          />
          <div className="flex items-center justify-between border-t pt-2 text-base font-semibold">
            <dt>Estimated total</dt>
            <dd className="tabular-nums" data-testid="cart-total">
              {formatMoney(totals.total, currency)}
            </dd>
          </div>
          <p className="text-muted-foreground text-xs">
            Prices are confirmed by the server; the final bill is created at billing.
          </p>
        </dl>
        <div className="grid grid-cols-2 gap-2">
          <Button
            className="col-span-2 h-12 text-base"
            onClick={() => onSubmit("send")}
            disabled={busy || !hasNewLines}
          >
            {pending === "send" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ChefHat className="size-4" aria-hidden />
            )}
            Send to kitchen
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onSubmit("save")}
            disabled={busy || (!existing && !hasNewLines)}
          >
            {pending === "save" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            Save
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onSubmit("hold")}
            disabled={busy || (!existing && !hasNewLines)}
          >
            {pending === "hold" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <PauseCircle className="size-4" aria-hidden />
            )}
            Hold
          </Button>
          {canCheckout ? (
            <Button
              variant={hasNewLines ? "secondary" : "default"}
              className="col-span-2 h-11"
              onClick={() => onSubmit("checkout")}
              disabled={busy || (!existing && !hasNewLines)}
            >
              {pending === "checkout" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <CreditCard className="size-4" aria-hidden />
              )}
              {hasNewLines ? "Send & checkout" : "Checkout"}
            </Button>
          ) : null}
        </div>
      </footer>
    </section>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-muted-foreground flex items-center justify-between">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function CustomerField({
  id,
  label,
  value,
  error,
  disabled,
  type = "text",
  autoComplete,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  disabled: boolean;
  type?: string;
  autoComplete?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10"
        aria-invalid={Boolean(error)}
      />
      {error ? (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CartLineRow({
  line,
  currency,
  disabled,
  onChange,
  onRemove,
  onNote,
}: {
  line: CartLine;
  currency: string;
  disabled: boolean;
  onChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onNote: (key: string, notes: string) => void;
}) {
  const [editingNote, setEditingNote] = useState(line.notes !== "");
  return (
    <li className="bg-card rounded-lg border p-3" aria-label={line.name} data-testid="cart-line">
      <div className="flex gap-3">
        <MenuImage
          src={line.imageUrl}
          alt={line.name}
          sizes="48px"
          className="size-12 shrink-0 rounded-md"
        />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <VegMark isVeg={line.isVeg} />
            <span className="truncate">{line.name}</span>
          </p>
          <p className="text-muted-foreground text-xs tabular-nums">
            {formatMoney(line.unitPrice, currency)} each
          </p>
        </div>
        <span className="text-sm font-semibold tabular-nums" data-testid="line-total">
          {formatMoney(line.unitPrice * line.quantity, currency)}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center rounded-lg border">
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-r-none"
            onClick={() => onChange(line.key, -1)}
            disabled={disabled || line.quantity <= 1}
            aria-label={`Decrease ${line.name}`}
          >
            <Minus className="size-4" aria-hidden />
          </Button>
          <span
            className="w-9 text-center text-sm font-semibold tabular-nums"
            aria-label={`Quantity of ${line.name}`}
          >
            {line.quantity}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-l-none"
            onClick={() => onChange(line.key, 1)}
            disabled={disabled || line.quantity >= MAX_QUANTITY}
            aria-label={`Increase ${line.name}`}
          >
            <Plus className="size-4" aria-hidden />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-10", editingNote && "text-primary")}
            onClick={() => setEditingNote((v) => !v)}
            disabled={disabled}
            aria-expanded={editingNote}
          >
            <StickyNote className="size-4" aria-hidden />
            Note
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-destructive size-10"
            onClick={() => onRemove(line.key)}
            disabled={disabled}
            aria-label={`Remove ${line.name}`}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
      {editingNote ? (
        <Input
          className="mt-2 h-10"
          placeholder="e.g. no onion, extra spicy"
          value={line.notes}
          maxLength={200}
          onChange={(e) => onNote(line.key, e.target.value)}
          aria-label={`Note for ${line.name}`}
          disabled={disabled}
        />
      ) : null}
    </li>
  );
}
