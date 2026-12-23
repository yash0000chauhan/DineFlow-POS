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

import { invoicesHref } from "../invoices-url";
import {
  INVOICE_METHOD_FILTERS,
  INVOICE_RANGE_FILTERS,
  type InvoicesFilter,
  PAYMENT_METHOD_LABEL,
} from "../schemas";

const RANGE_LABEL: Record<(typeof INVOICE_RANGE_FILTERS)[number], string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
};

export function InvoicesToolbar({ filters }: { filters: InvoicesFilter }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q);

  useEffect(() => {
    const clean = query.trim().replace(/[^A-Za-z0-9-]/g, "");
    if (clean === filters.q) return;
    const timer = setTimeout(() => {
      startTransition(() => router.replace(invoicesHref(filters, { q: clean }), { scroll: false }));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, filters, router]);

  const go = (patch: Partial<InvoicesFilter>) =>
    startTransition(() => router.replace(invoicesHref(filters, patch), { scroll: false }));

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_repeat(2,11rem)]">
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Invoice or order number…"
          aria-label="Search invoices"
          className="h-10 pr-9 pl-9"
          maxLength={30}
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
        onValueChange={(v) => go({ range: v as InvoicesFilter["range"] })}
      >
        <SelectTrigger className="h-10 w-full" aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {INVOICE_RANGE_FILTERS.map((r) => (
            <SelectItem key={r} value={r}>
              {RANGE_LABEL[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.method}
        onValueChange={(v) => go({ method: v as InvoicesFilter["method"] })}
      >
        <SelectTrigger className="h-10 w-full" aria-label="Payment method">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {INVOICE_METHOD_FILTERS.map((m) => (
            <SelectItem key={m} value={m}>
              {m === "all" ? "All methods" : PAYMENT_METHOD_LABEL[m]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
