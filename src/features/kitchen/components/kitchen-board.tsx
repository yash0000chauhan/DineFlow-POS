"use client";

import { AlertTriangle, Ban, ChefHat, Clock, Loader2, RefreshCw, Utensils, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ORDER_TYPE_LABEL } from "@/features/orders/schemas";
import { cn } from "@/lib/utils";

import { setTicketStatus } from "../actions";
import {
  dismissTickets,
  getDismissedServerSnapshot,
  getDismissedSnapshot,
  parseDismissed,
  subscribeDismissed,
} from "../dismissed-tickets";
import type { KitchenTicket } from "../queries";
import {
  ACTION_LABEL,
  DELAY_MINUTES,
  elapsedMinutes,
  formatElapsed,
  isDelayed,
  NEXT_STAGE,
  STAGE_LABEL,
  TICKET_STAGES,
  type TicketStage,
} from "../schemas";

const POLL_MS = 15_000;

const COLUMN_STYLE: Record<TicketStage, string> = {
  pending: "bg-amber-50 border-amber-200",
  preparing: "bg-sky-50 border-sky-200",
  ready: "bg-emerald-50 border-emerald-200",
};

export function KitchenBoard({
  tickets,
  generatedAt,
  timeZone,
}: {
  tickets: KitchenTicket[];
  generatedAt: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [clock, setClock] = useState(() => new Date(generatedAt).getTime());
  const now = Math.max(clock, new Date(generatedAt).getTime());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const dismissedRaw = useSyncExternalStore(
    subscribeDismissed,
    getDismissedSnapshot,
    getDismissedServerSnapshot,
  );
  const dismissed = useMemo(() => parseDismissed(dismissedRaw), [dismissedRaw]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") startRefresh(() => router.refresh());
    };
    const poll = setInterval(refresh, POLL_MS);
    const tick = setInterval(() => setClock(Date.now()), 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [router]);

  async function advance(ticket: KitchenTicket) {
    if (busyKey) return;
    setBusyKey(ticket.key);
    try {
      const result = await setTicketStatus({
        orderId: ticket.orderId,
        kotNumber: ticket.kotNumber,
        status: NEXT_STAGE[ticket.stage],
      });
      if (!result.ok) toast.error(result.error);
      else
        toast.success(
          `KOT ${ticket.kotNumber} · ${NEXT_STAGE[ticket.stage] === "served" ? "served" : STAGE_LABEL[NEXT_STAGE[ticket.stage] as TicketStage].toLowerCase()}`,
        );
    } catch (error) {
      console.error("Kitchen ticket update failed", error);
      toast.error("Couldn't reach the server. Check the connection and try again.");
    } finally {
      setBusyKey(null);
      startRefresh(() => router.refresh());
    }
  }

  const updated = new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(generatedAt));
  const active = tickets.filter((t) => !t.withdrawn);
  const withdrawn = tickets.filter((t) => t.withdrawn && !dismissed.has(t.key));
  const delayed = active.filter((t) => isDelayed(t.stage, elapsedMinutes(t.sentAt, now))).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Kitchen</h1>
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {active.length} open {active.length === 1 ? "ticket" : "tickets"}
            {delayed ? ` · ${delayed} delayed (over ${DELAY_MINUTES} min)` : ""} · Updated {updated}
            , refreshes every 15 seconds
          </p>
        </div>
        <Button
          variant="outline"
          className="h-11"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden />
          Refresh
        </Button>
      </div>

      {withdrawn.length > 0 ? (
        <section
          aria-label="Cancelled tickets"
          className="border-destructive/40 bg-destructive/5 space-y-2 rounded-xl border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-destructive flex items-center gap-2 px-1 font-semibold">
              <Ban className="size-4" aria-hidden />
              Cancelled — don&apos;t prepare ({withdrawn.length})
            </h2>
            {withdrawn.length > 1 ? (
              <Button
                variant="ghost"
                className="h-10"
                onClick={() => dismissTickets(withdrawn.map((t) => t.key))}
              >
                Dismiss all
              </Button>
            ) : null}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {withdrawn.map((ticket) => (
              <li
                key={ticket.key}
                className="bg-card flex items-start justify-between gap-2 rounded-lg border p-3 text-sm"
                aria-label={`Cancelled KOT ${ticket.kotNumber}, order ${ticket.orderNumber}`}
                data-testid="kitchen-cancelled"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {ticket.tableLabel
                      ? `Table ${ticket.tableLabel}`
                      : ORDER_TYPE_LABEL[ticket.orderType]}{" "}
                    <span className="text-muted-foreground font-normal">
                      · KOT {ticket.kotNumber} · Order #{ticket.orderNumber}
                    </span>
                  </p>
                  <p className="text-muted-foreground line-through">
                    {ticket.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ")}
                  </p>
                  <p className="text-destructive">
                    {ticket.orderCancelled
                      ? `Order cancelled${ticket.cancelReason ? `: ${ticket.cancelReason}` : ""}`
                      : "Items voided by a manager"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  className="h-10 shrink-0"
                  onClick={() => dismissTickets([ticket.key])}
                >
                  <X className="size-4" aria-hidden />
                  Dismiss
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {active.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="No open tickets"
          description="Orders sent from the POS appear here automatically."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {TICKET_STAGES.map((stage) => {
            const column = active.filter((t) => t.stage === stage);
            return (
              <section
                key={stage}
                aria-label={`${STAGE_LABEL[stage]} tickets`}
                className={cn("min-w-0 space-y-3 rounded-xl border p-3", COLUMN_STYLE[stage])}
                data-testid={`kitchen-column-${stage}`}
              >
                <h2 className="flex items-center justify-between px-1 font-semibold">
                  {STAGE_LABEL[stage]}
                  <Badge variant="secondary">{column.length}</Badge>
                </h2>
                {column.length === 0 ? (
                  <p className="text-muted-foreground px-1 py-6 text-center text-sm">
                    Nothing here
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {column.map((ticket) => (
                      <TicketCard
                        key={ticket.key}
                        ticket={ticket}
                        now={now}
                        busy={busyKey === ticket.key}
                        disabled={busyKey !== null}
                        onAdvance={() => advance(ticket)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TicketCard({
  ticket,
  now,
  busy,
  disabled,
  onAdvance,
}: {
  ticket: KitchenTicket;
  now: number;
  busy: boolean;
  disabled: boolean;
  onAdvance: () => void;
}) {
  const minutes = elapsedMinutes(ticket.sentAt, now);
  const delayed = isDelayed(ticket.stage, minutes);
  const where = ticket.tableLabel
    ? `Table ${ticket.tableLabel}`
    : `${ORDER_TYPE_LABEL[ticket.orderType]}${ticket.customerName ? ` · ${ticket.customerName}` : ""}`;

  return (
    <li
      className={cn(
        "bg-card space-y-3 rounded-lg border p-3 shadow-xs",
        delayed && "border-destructive ring-destructive/30 ring-2",
      )}
      aria-label={`KOT ${ticket.kotNumber}, order ${ticket.orderNumber}`}
      data-testid="kitchen-ticket"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg leading-tight font-bold">{where}</p>
          <p className="text-muted-foreground text-xs">
            KOT {ticket.kotNumber} · Order #{ticket.orderNumber}
          </p>
        </div>
        <p
          className={cn(
            "flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums",
            delayed ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {delayed ? (
            <AlertTriangle className="size-4" aria-hidden />
          ) : (
            <Clock className="size-4" aria-hidden />
          )}
          {formatElapsed(minutes)}
          {delayed ? <span className="sr-only"> (delayed)</span> : null}
        </p>
      </div>

      <ul className="space-y-1.5">
        {ticket.lines.map((line) => (
          <li key={line.id} className={cn(line.cancelled && "text-muted-foreground")}>
            <p className={cn("flex gap-2 text-base", line.cancelled && "line-through")}>
              <span className="font-bold tabular-nums">{line.quantity}×</span>
              <span className="min-w-0 font-medium break-words">{line.name}</span>
            </p>
            {line.cancelled ? (
              <Badge variant="destructive" className="ml-6">
                Voided
              </Badge>
            ) : null}
            {line.notes && !line.cancelled ? (
              <p className="ml-6 rounded bg-amber-100 px-2 py-0.5 text-sm font-medium text-amber-900">
                {line.notes}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {ticket.orderNotes ? (
        <p className="text-muted-foreground border-t pt-2 text-sm">Note: {ticket.orderNotes}</p>
      ) : null}

      <Button
        className={cn(
          "h-12 w-full text-base",
          ticket.stage === "ready" && "bg-success hover:bg-success/90",
        )}
        onClick={onAdvance}
        disabled={disabled}
      >
        {busy ? (
          <Loader2 className="size-5 animate-spin" aria-hidden />
        ) : (
          <Utensils className="size-5" aria-hidden />
        )}
        {ACTION_LABEL[ticket.stage]}
        <span className="sr-only"> for KOT {ticket.kotNumber}</span>
      </Button>
    </li>
  );
}
