import { z } from "zod";

export const TICKET_STAGES = ["pending", "preparing", "ready"] as const;
export type TicketStage = (typeof TICKET_STAGES)[number];

/** The only allowed moves: one step forward. Served tickets leave the board. */
export const NEXT_STAGE = {
  pending: "preparing",
  preparing: "ready",
  ready: "served",
} as const satisfies Record<TicketStage, string>;

export const STAGE_LABEL: Record<TicketStage, string> = {
  pending: "New",
  preparing: "Preparing",
  ready: "Ready",
};

export const ACTION_LABEL: Record<TicketStage, string> = {
  pending: "Start preparing",
  preparing: "Mark ready",
  ready: "Mark served",
};

/** Tickets waiting or cooking longer than this are highlighted as delayed. */
export const DELAY_MINUTES = 15;

export const ticketStatusSchema = z.object({
  orderId: z.uuid(),
  kotNumber: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  status: z.enum(["preparing", "ready", "served"]),
});

export function elapsedMinutes(sentAt: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(sentAt).getTime()) / 60_000));
}

export function formatElapsed(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

export function isDelayed(stage: TicketStage, minutes: number): boolean {
  return stage !== "ready" && minutes >= DELAY_MINUTES;
}
