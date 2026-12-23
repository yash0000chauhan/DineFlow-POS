"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { authorize } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { ticketStatusSchema } from "./schemas";

const MESSAGES: Record<string, string> = {
  not_authenticated: "Your session has expired. Please sign in again.",
  forbidden: "You don't have permission to update kitchen tickets.",
  order_not_found: "This order no longer exists.",
  order_cancelled: "This order was cancelled. Don't prepare it.",
  invalid_transition:
    "This ticket was already updated on another screen. The board has been refreshed.",
};

export async function setTicketStatus(input: unknown): Promise<ActionResult<{ updated: number }>> {
  const auth = await authorize("kitchen:view");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(ticketStatusSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_ticket_status", {
    p_order_id: parsed.data.orderId,
    p_kot_number: parsed.data.kotNumber,
    p_status: parsed.data.status,
  });
  if (error) {
    console.error("set_ticket_status failed", error.code, error.message);
    return fail(MESSAGES[error.message] ?? "The ticket could not be updated. Please try again.", {
      form: [error.message],
    });
  }
  revalidatePath("/kitchen");
  revalidatePath(`/orders/${parsed.data.orderId}`);
  return ok({ updated: (data as { updated: number }).updated });
}
