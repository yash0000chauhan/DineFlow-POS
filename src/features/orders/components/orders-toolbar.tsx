"use client";

import { Loader2, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { ordersHref } from "../orders-url";
import {
  ORDER_RANGE_FILTERS,
  ORDER_STATUS_FILTERS,
  ORDER_TYPE_LABEL,
  ORDER_TYPES,
  type OrdersFilter,
} from "../schemas";

const STATUS_LABEL: Record<(typeof ORDER_STATUS_FILTERS)[number], string> = {
  all: "All statuses",
  active: "Active",
  held: "On hold",
  billed: "Billed",
  paid: "Paid",
  cancelled: "Cancelled",
};

const RANGE_LABEL: Record<(typeof ORDER_RANGE_FILTERS)[number], string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
};

export function OrdersToolbar({ filters }: { filters: OrdersFilter }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q);

  useEffect(() => {
    if (query.trim() === filters.q) return;
    const timer = setTimeout(() => {
      startTransition(() =>
        router.replace(ordersHref(filters, { q: query.trim() }), { scroll: false }),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [query, filters, router]);

  const go = (patch: Partial<OrdersFilter>) =>
    startTransition(() => router.replace(ordersHref(filters, patch), { scroll: false }));

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_repeat(3,11rem)]">
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Order number or customer…"
          aria-label="Search orders"
          className="h-10 pr-9 pl-9"
          maxLength={60}
        />
        {pending ? (
          <Loader2
            className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin"
            aria-label="Loading"
          />
        ) : null}
      </div>
      <Select
        value={filters.range}
        onValueChange={(v) => go({ range: v as OrdersFilter["range"] })}
      >
        <SelectTrigger className="h-10 w-full" aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ORDER_RANGE_FILTERS.map((r) => (
            <SelectItem key={r} value={r}>
              {RANGE_LABEL[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.status}
        onValueChange={(v) => go({ status: v as OrdersFilter["status"] })}
      >
        <SelectTrigger className="h-10 w-full" aria-label="Order status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ORDER_STATUS_FILTERS.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.type} onValueChange={(v) => go({ type: v as OrdersFilter["type"] })}>
        <SelectTrigger className="h-10 w-full" aria-label="Order type">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All order types</SelectItem>
          {ORDER_TYPES.map((t) => (
            <SelectItem key={t} value={t}>
              {ORDER_TYPE_LABEL[t]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
