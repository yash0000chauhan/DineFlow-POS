"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { authorize } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { billingErrorMessage } from "./errors";
import { settleSchema } from "./schemas";

export type SettleResult = {
  invoiceId: string;
  invoiceNumber: string;
  orderId: string;
  total: number;
  change: number;
  duplicate: boolean;
};

export async function settleOrder(input: unknown): Promise<ActionResult<SettleResult>> {
  const auth = await authorize("billing:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(settleSchema, input);
  if (!parsed.ok) return parsed.result;
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("settle_order", {
    p_order_id: v.orderId,
    p_client_request_id: v.requestId,
    p_discount: v.discount ?? undefined,
    p_discount_reason: v.discountReason || undefined,
    p_payments: v.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      ...(p.method === "cash" && p.tendered !== undefined ? { tendered: p.tendered } : {}),
      ...(p.method !== "cash" && p.reference ? { reference: p.reference } : {}),
    })),
  });
  if (error) {
    console.error("settle_order failed", error.code, error.message);
    return fail(billingErrorMessage(error.message), { form: [error.message] });
  }

  const result = data as {
    invoice_id: string;
    invoice_number: string;
    order_id: string;
    total: number;
    change: number;
    duplicate: boolean;
  };
  for (const path of ["/pos", "/tables", "/orders", "/invoices", "/dashboard", "/kitchen"]) {
    revalidatePath(path);
  }
  revalidatePath(`/orders/${result.order_id}`);
  return ok({
    invoiceId: result.invoice_id,
    invoiceNumber: result.invoice_number,
    orderId: result.order_id,
    total: result.total,
    change: result.change,
    duplicate: result.duplicate,
  });
}
