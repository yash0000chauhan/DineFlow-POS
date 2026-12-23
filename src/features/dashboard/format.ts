import type { OrderStatus, OrderType, PaymentMethod } from "./schemas";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  cash: "Cash",
  other: "Other",
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  open: "In progress",
  billed: "Billed",
  paid: "Paid",
  cancelled: "Cancelled",
};

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

/** Labels for trend buckets: "YYYY-MM-DDTHH:00" → "1 pm", "YYYY-MM-DD" → "23 Dec". */
export function formatBucket(bucket: string, unit: "hour" | "day"): string {
  if (unit === "hour") {
    const hour = Number(bucket.slice(11, 13));
    const suffix = hour < 12 ? "am" : "pm";
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${h12} ${suffix}`;
  }
  const [year, month, day] = bucket.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}
