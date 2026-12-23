"use client";

import {
  ArchiveRestore,
  CreditCard,
  Ban,
  Clock,
  ExternalLink,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { setTableActive } from "../actions";
import type { FloorTable } from "../queries";
import { TABLE_STATUS_FILTERS } from "../schemas";
import { TableFormDialog } from "./table-form-dialog";

type StatusFilter = (typeof TABLE_STATUS_FILTERS)[number];
const STATUS_LABEL: Record<StatusFilter, string> = {
  all: "All active tables",
  available: "Available",
  occupied: "Occupied",
  inactive: "Deactivated",
};

export function TablesBoard({
  tables,
  currency,
  timeZone,
  canManage,
  canOrder,
  canBill,
  showAmounts,
}: {
  tables: FloorTable[];
  currency: string;
  timeZone: string;
  canManage: boolean;
  canOrder: boolean;
  canBill: boolean;
  showAmounts: boolean;
}) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [dialog, setDialog] = useState<{ open: boolean; table: FloorTable | null }>({
    open: false,
    table: null,
  });
  const [confirm, setConfirm] = useState<FloorTable | null>(null);
  const [confirming, startConfirm] = useTransition();

  const areas = useMemo(() => [...new Set(tables.map((t) => t.area))].sort(), [tables]);
  const active = tables.filter((t) => t.isActive);
  const occupied = active.filter((t) => t.order).length;

  const visible = tables.filter((t) => {
    if (status === "inactive" ? t.isActive : !t.isActive) return false;
    if (status === "available" && t.order) return false;
    if (status === "occupied" && !t.order) return false;
    if (area !== "all" && t.area !== area) return false;
    const term = query.trim().toLowerCase();
    return !term || t.label.toLowerCase().includes(term);
  });
  const grouped = new Map<string, FloorTable[]>();
  for (const t of visible) grouped.set(t.area, [...(grouped.get(t.area) ?? []), t]);

  function toggleActive() {
    if (!confirm) return;
    startConfirm(async () => {
      const result = await setTableActive({ id: confirm.id, active: !confirm.isActive });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Table ${confirm.label} ${confirm.isActive ? "deactivated" : "restored"}`);
      setConfirm(null);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tables"
        description={`${occupied} of ${active.length} tables occupied`}
        actions={
          canManage ? (
            <Button className="h-10" onClick={() => setDialog({ open: true, table: null })}>
              <Plus className="size-4" aria-hidden />
              New table
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tables…"
            aria-label="Search tables"
            className="h-10 pl-9"
            maxLength={40}
          />
        </div>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger className="h-10 sm:w-44" aria-label="Filter by area">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All areas</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="h-10 sm:w-48" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TABLE_STATUS_FILTERS.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {tables.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No tables yet"
          description={
            canManage
              ? "Add your dining tables to start taking dine-in orders."
              : "An owner or manager has not added tables yet."
          }
          action={
            canManage ? (
              <Button onClick={() => setDialog({ open: true, table: null })}>
                <Plus className="size-4" aria-hidden />
                Add first table
              </Button>
            ) : null
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No tables match these filters"
          description="Try another area, status or search."
        />
      ) : (
        [...grouped.entries()].map(([areaName, list]) => (
          <section key={areaName} aria-label={areaName} className="space-y-3">
            <h2 className="text-muted-foreground text-sm font-semibold">{areaName}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  currency={currency}
                  timeZone={timeZone}
                  canManage={canManage}
                  canOrder={canOrder}
                  canBill={canBill}
                  showAmounts={showAmounts}
                  onEdit={() => setDialog({ open: true, table })}
                  onToggleActive={() => setConfirm(table)}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {canManage ? (
        <>
          <TableFormDialog
            open={dialog.open}
            onOpenChange={(open) => setDialog((s) => ({ ...s, open }))}
            table={dialog.table}
            areas={areas}
            nextSortOrder={tables.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1}
          />
          <ConfirmDialog
            open={confirm !== null}
            onOpenChange={(open) => !open && setConfirm(null)}
            pending={confirming}
            destructive={confirm?.isActive ?? false}
            title={
              confirm
                ? `${confirm.isActive ? "Deactivate" : "Restore"} table ${confirm.label}?`
                : ""
            }
            description={
              confirm?.isActive
                ? "The table will no longer be offered for new dine-in orders. Past orders keep their table history."
                : "The table becomes available for new orders again."
            }
            confirmLabel={confirm?.isActive ? "Deactivate" : "Restore"}
            onConfirm={toggleActive}
          />
        </>
      ) : null}
    </div>
  );
}

function TableCard({
  table,
  currency,
  timeZone,
  canManage,
  canOrder,
  canBill,
  showAmounts,
  onEdit,
  onToggleActive,
}: {
  table: FloorTable;
  currency: string;
  timeZone: string;
  canManage: boolean;
  canOrder: boolean;
  canBill: boolean;
  showAmounts: boolean;
  onEdit: () => void;
  onToggleActive: () => void;
}) {
  const occupied = table.order !== null;
  return (
    <li
      aria-label={`Table ${table.label}`}
      data-testid="table-card"
      className={cn(
        "bg-card flex flex-col gap-3 rounded-xl border p-4",
        occupied && "border-primary/50 bg-accent/40",
        !table.isActive && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xl font-semibold tracking-tight">{table.label}</p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <Users className="size-3.5" aria-hidden />
            {table.capacity} seats
          </p>
        </div>
        <div className="flex items-center gap-1">
          {!table.isActive ? (
            <Badge variant="secondary">Deactivated</Badge>
          ) : occupied ? (
            <Badge className="bg-primary text-primary-foreground border-0">Occupied</Badge>
          ) : (
            <Badge className="bg-success/15 text-success border-0">Available</Badge>
          )}
          {canManage ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label={`Actions for table ${table.label}`}
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="size-4" aria-hidden />
                  Edit table
                </DropdownMenuItem>
                {table.isActive ? (
                  <DropdownMenuItem
                    onSelect={onToggleActive}
                    disabled={occupied}
                    variant="destructive"
                  >
                    <Ban className="size-4" aria-hidden />
                    {occupied ? "Deactivate (close order first)" : "Deactivate"}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={onToggleActive}>
                    <ArchiveRestore className="size-4" aria-hidden />
                    Restore
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {table.order ? (
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-2 font-medium">
            Order #{table.order.orderNumber}
            {table.order.held ? <Badge variant="secondary">On hold</Badge> : null}
          </p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            <Clock className="size-3.5" aria-hidden />
            Since{" "}
            {new Date(table.order.openedAt).toLocaleTimeString("en-IN", {
              timeZone,
              hour: "numeric",
              minute: "2-digit",
            })}
            {" · "}
            {table.order.itemCount} items
          </p>
          {showAmounts ? (
            <p className="tabular-nums" data-testid="table-order-value">
              {formatMoney(table.order.subtotal, currency)}
              <span className="text-muted-foreground ml-1 text-xs">before tax</span>
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {table.isActive ? "Ready for guests" : "Not in service"}
        </p>
      )}

      {table.isActive && canOrder ? (
        <div className="mt-auto flex gap-2">
          {table.order ? (
            <>
              <Button asChild className="h-10 flex-1">
                <Link href={`/pos?order=${table.order.id}`}>
                  <ShoppingCart className="size-4" aria-hidden />
                  Open order
                </Link>
              </Button>
              {canBill ? (
                <Button asChild variant="outline" className="h-10">
                  <Link
                    href={`/orders/${table.order.id}/checkout`}
                    aria-label={`Checkout table ${table.label}`}
                  >
                    <CreditCard className="size-4" aria-hidden />
                    Bill
                  </Link>
                </Button>
              ) : null}
              <Button
                asChild
                variant="outline"
                className="h-10"
                aria-label={`Order details for table ${table.label}`}
              >
                <Link href={`/orders/${table.order.id}`}>
                  <ExternalLink className="size-4" aria-hidden />
                </Link>
              </Button>
            </>
          ) : (
            <Button asChild variant="outline" className="h-10 flex-1">
              <Link href={`/pos?table=${table.id}`}>
                <Plus className="size-4" aria-hidden />
                Start order
              </Link>
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
