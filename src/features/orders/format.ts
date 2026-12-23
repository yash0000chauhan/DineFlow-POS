import type { OrderStatus, PaymentState } from "./queries";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  open: "Active",
  billed: "Billed",
  paid: "Paid",
  cancelled: "Cancelled",
};

export const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  open: "bg-accent text-accent-foreground",
  billed: "bg-warning/15 text-warning",
  paid: "bg-success/15 text-success",
  cancelled: "bg-destructive/10 text-destructive",
};

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  not_billed: "Not billed",
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid",
};

/** Full date with year, for invoices and receipts. */
export function formatFullDateTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
