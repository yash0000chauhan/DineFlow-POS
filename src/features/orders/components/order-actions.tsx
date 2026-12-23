"use client";

import { ChefHat, Loader2, ShoppingCart, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { cancelOrder, cancelOrderItem, sendOrderToKitchen } from "../actions";

export function OrderActions({
  orderId,
  orderNumber,
  canEdit,
  canCancel,
  hasUnsent,
}: {
  orderId: string;
  orderNumber: number;
  canEdit: boolean;
  canCancel: boolean;
  hasUnsent: boolean;
}) {
  const [sending, startSend] = useTransition();
  const [cancelOpen, setCancelOpen] = useState(false);

  function send() {
    startSend(async () => {
      const result = await sendOrderToKitchen({ orderId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.kotNumber
          ? `Sent to the kitchen (KOT ${result.data.kotNumber})`
          : "Everything was already sent",
      );
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canEdit ? (
        <Button asChild className="h-10">
          <Link href={`/pos?order=${orderId}`}>
            <ShoppingCart className="size-4" aria-hidden />
            Resume in POS
          </Link>
        </Button>
      ) : null}
      {canEdit && hasUnsent ? (
        <Button variant="outline" className="h-10" onClick={send} disabled={sending}>
          {sending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ChefHat className="size-4" aria-hidden />
          )}
          Send to kitchen
        </Button>
      ) : null}
      {canCancel ? (
        <Button
          variant="outline"
          className="text-destructive hover:text-destructive h-10"
          onClick={() => setCancelOpen(true)}
        >
          <XCircle className="size-4" aria-hidden />
          Cancel order
        </Button>
      ) : null}
      <ReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel order #${orderNumber}?`}
        description="Kitchen tickets are cancelled and the table is released. This cannot be undone and is recorded in the audit log."
        confirmLabel="Cancel order"
        onConfirm={(reason) => cancelOrder({ orderId, reason })}
        successMessage={`Order #${orderNumber} cancelled`}
      />
    </div>
  );
}

export function CancelItemButton({ itemId, itemName }: { itemId: string; itemName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive hover:text-destructive h-8"
        onClick={() => setOpen(true)}
      >
        Void
      </Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        title={`Void ${itemName}?`}
        description="The kitchen ticket line is cancelled and the item is removed from the bill. This is recorded in the audit log."
        confirmLabel="Void item"
        onConfirm={(reason) => cancelOrderItem({ itemId, reason })}
        successMessage={`${itemName} voided`}
      />
    </>
  );
}

function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  successMessage,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  successMessage: string;
  onConfirm: (reason: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (reason.trim().length < 3) {
      setError("Enter a reason of at least 3 characters.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onConfirm(reason.trim());
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(successMessage);
      setReason("");
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="cancel-reason">Reason</Label>
          <Textarea
            id="cancel-reason"
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Guest changed their mind"
            aria-invalid={Boolean(error)}
          />
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
