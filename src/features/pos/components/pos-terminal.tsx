"use client";

import { ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { saveOrder } from "@/features/orders/actions";
import type { OrderLine, PosCategory, PosMenuItem, PosTable } from "@/features/orders/queries";
import { saveOrderSchema } from "@/features/orders/schemas";
import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/stores/cart-store";

import { type CartLine, type Draft, estimateTotals, itemCount } from "../cart";
import { CartPanel, type CartErrors } from "./cart-panel";
import { MenuPanel } from "./menu-panel";

export type ExistingOrder = {
  id: string;
  orderNumber: number;
  type: Draft["type"];
  tableId: string | null;
  guests: number | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  unsentLines: CartLine[];
  sentLines: OrderLine[];
};

type Action = "save" | "hold" | "send" | "checkout";

export function PosTerminal({
  ownerKey,
  currency,
  rates,
  categories,
  items,
  tables,
  existingOrder,
  presetTableId,
  canCheckout,
}: {
  ownerKey: string;
  currency: string;
  rates: { taxRateBps: number; serviceChargeBps: number };
  categories: PosCategory[];
  items: PosMenuItem[];
  tables: PosTable[];
  existingOrder: ExistingOrder | null;
  presetTableId: string | null;
  canCheckout: boolean;
}) {
  const router = useRouter();
  const draft = useCartStore((s) => s.draft);
  const store = useCartStore;
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [, startTransition] = useTransition();
  const [errors, setErrors] = useState<CartErrors>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(useCartStore.persist.rehydrate()).then(() => {
      if (cancelled) return;
      const { draft: saved, reset, claim, update } = useCartStore.getState();
      if (existingOrder) {
        // Opening an order: the server copy wins unless this tab already holds unsaved edits to it.
        if (!saved || saved.ownerKey !== ownerKey || saved.orderId !== existingOrder.id) {
          reset(ownerKey, {
            orderId: existingOrder.id,
            orderNumber: existingOrder.orderNumber,
            type: existingOrder.type,
            tableId: existingOrder.tableId,
            guests: existingOrder.guests,
            customerName: existingOrder.customerName ?? "",
            customerPhone: existingOrder.customerPhone ?? "",
            deliveryAddress: existingOrder.deliveryAddress ?? "",
            notes: existingOrder.notes ?? "",
            lines: existingOrder.unsentLines,
          });
        }
      } else {
        claim(ownerKey);
        const current = useCartStore.getState().draft;
        if (current?.orderId) reset(ownerKey);
        if (presetTableId) update({ type: "dine_in", tableId: presetTableId });
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [ownerKey, existingOrder, presetTableId]);

  const quantities = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of draft?.lines ?? [])
      map.set(line.menuItemId, (map.get(line.menuItemId) ?? 0) + line.quantity);
    return map;
  }, [draft?.lines]);

  if (!ready || !draft) {
    return (
      <div
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
        aria-busy="true"
        aria-label="Loading POS"
      >
        <div className="space-y-4">
          <Skeleton className="h-11 w-full" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-[70vh] rounded-xl lg:block" />
      </div>
    );
  }

  const sentLines = existingOrder?.sentLines ?? [];
  const activeSent = sentLines.filter((l) => l.kitchenStatus !== "cancelled");
  const totals = estimateTotals([...activeSent, ...draft.lines], rates);
  const count = itemCount([...activeSent, ...draft.lines]);

  function addToCart(item: PosMenuItem) {
    if (!item.isAvailable) return;
    store.getState().add({
      menuItemId: item.id,
      name: item.name,
      unitPrice: item.price,
      imageUrl: item.imageUrl,
      isVeg: item.isVeg,
    });
  }

  function submit(action: Action) {
    if (!draft || pending) return;
    if (action === "checkout" && draft.orderId && draft.lines.length === 0) {
      setPending("checkout");
      router.push(`/orders/${draft.orderId}/checkout`);
      return;
    }
    const input = {
      orderId: draft.orderId,
      requestId: draft.requestId,
      type: draft.type,
      tableId: draft.type === "dine_in" ? draft.tableId : null,
      guests: draft.type === "dine_in" ? draft.guests : null,
      customerName: draft.customerName,
      customerPhone: draft.customerPhone,
      deliveryAddress: draft.type === "delivery" ? draft.deliveryAddress : "",
      notes: draft.notes,
      lines: draft.lines.map((l) => ({
        menuItemId: l.menuItemId,
        quantity: l.quantity,
        notes: l.notes,
      })),
      action: action === "checkout" ? ("send" as const) : action,
    };

    const check = saveOrderSchema.safeParse(input);
    if (!check.success) {
      const next: CartErrors = {};
      for (const issue of check.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !(field in next))
          next[field as keyof CartErrors] = issue.message;
      }
      setErrors(next);
      if (!window.matchMedia("(min-width: 1024px)").matches) setCartOpen(true);
      toast.error(check.error.issues[0]?.message ?? "Please complete the order details.");
      return;
    }
    setErrors({});
    setPending(action);

    startTransition(async () => {
      const result = await saveOrder(input);
      setPending(null);
      if (!result.ok) {
        toast.error(result.error);
        if (
          result.fieldErrors?.form?.includes("item_unavailable") ||
          result.fieldErrors?.form?.includes("table_occupied")
        ) {
          router.refresh();
        }
        return;
      }

      const { orderId, orderNumber, kotNumber } = result.data;
      if (action === "checkout") {
        if (kotNumber)
          toast.success(`Order #${orderNumber} sent to the kitchen (KOT ${kotNumber})`);
        setCartOpen(false);
        store.getState().reset(ownerKey);
        router.push(`/orders/${orderId}/checkout`);
        return;
      }
      if (action === "send") {
        toast.success(
          kotNumber
            ? `Order #${orderNumber} sent to the kitchen (KOT ${kotNumber})`
            : `Order #${orderNumber} saved`,
        );
      } else if (action === "hold") {
        toast.success(`Order #${orderNumber} is on hold`);
      } else {
        toast.success(`Order #${orderNumber} saved`);
      }
      setCartOpen(false);

      if (action === "save") {
        store.getState().reset(ownerKey, {
          orderId,
          orderNumber,
          type: draft.type,
          tableId: draft.tableId,
          guests: draft.guests,
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          deliveryAddress: draft.deliveryAddress,
          notes: draft.notes,
          lines: draft.lines,
        });
        router.replace(`/pos?order=${orderId}`);
      } else {
        store.getState().reset(ownerKey);
        router.replace("/pos");
      }
      router.refresh();
    });
  }

  const panel = (
    <CartPanel
      draft={draft}
      sentLines={sentLines}
      tables={tables}
      currency={currency}
      rates={rates}
      pending={pending}
      errors={errors}
      onUpdate={(patch) => {
        setErrors({});
        store.getState().update(patch);
      }}
      onChange={(key, delta) => store.getState().change(key, delta)}
      onRemove={(key) => store.getState().remove(key)}
      onNote={(key, notes) => store.getState().note(key, notes)}
      onClear={() => setConfirmClear(true)}
      onSubmit={submit}
      canCheckout={canCheckout}
    />
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 pb-20 lg:pb-0">
        <MenuPanel
          categories={categories}
          items={items}
          currency={currency}
          quantities={quantities}
          onAdd={addToCart}
        />
      </div>

      <aside className="hidden lg:block">
        <div className="bg-card sticky top-20 h-[calc(100dvh-6rem)] overflow-hidden rounded-xl border">
          {panel}
        </div>
      </aside>

      <div className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t p-3 backdrop-blur lg:hidden">
        <Button className="h-12 w-full justify-between text-base" onClick={() => setCartOpen(true)}>
          <span className="flex items-center gap-2">
            <ShoppingBag className="size-5" aria-hidden />
            View order · {count} {count === 1 ? "item" : "items"}
          </span>
          <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
        </Button>
      </div>
      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="h-[92dvh] gap-0 p-0 lg:hidden">
          <SheetTitle className="sr-only">Current order</SheetTitle>
          <SheetDescription className="sr-only">Review items and send the order</SheetDescription>
          {panel}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        pending={false}
        destructive
        title="Clear unsent items?"
        description="All items that have not been saved or sent to the kitchen will be removed from this order."
        confirmLabel="Clear items"
        onConfirm={() => {
          store.getState().setLines([]);
          setConfirmClear(false);
          toast.success("Unsent items cleared");
        }}
      />
    </div>
  );
}
