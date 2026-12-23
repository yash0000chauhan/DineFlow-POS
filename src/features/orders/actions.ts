"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { authorize } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { orderErrorMessage } from "./errors";
import {
  cancelOrderItemSchema,
  cancelOrderSchema,
  saveOrderSchema,
  sendToKitchenSchema,
} from "./schemas";

type SaveResult = {
  orderId: string;
  orderNumber: number;
  kotNumber: number | null;
  subtotal: number;
  duplicate: boolean;
};

function revalidateOrders(orderId?: string) {
  revalidatePath("/pos");
  revalidatePath("/tables");
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  if (orderId) revalidatePath(`/orders/${orderId}`);
}

function failFromDb(
  error: { message: string; code?: string },
  context: string,
): ActionResult<never> {
  console.error(context, error.code, error.message);
  return fail(orderErrorMessage(error.message), { form: [error.message] });
}

export async function saveOrder(input: unknown): Promise<ActionResult<SaveResult>> {
  const auth = await authorize("pos:use");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(saveOrderSchema, input);
  if (!parsed.ok) return parsed.result;
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_order", {
    p_restaurant_id: auth.context.membership.restaurantId,
    p_order_id: v.orderId ?? undefined,
    p_client_request_id: v.requestId,
    p_type: v.type,
    p_table_id: v.tableId ?? undefined,
    p_guests: v.guests ?? undefined,
    p_customer_name: v.customerName,
    p_customer_phone: v.customerPhone,
    p_delivery_address: v.deliveryAddress,
    p_notes: v.notes,
    p_lines: v.lines.map((l) => ({
      menu_item_id: l.menuItemId,
      quantity: l.quantity,
      notes: l.notes,
    })),
    p_action: v.action,
  });
  if (error) return failFromDb(error, "save_order failed");

  const result = data as {
    order_id: string;
    order_number: number;
    kot_number: number | null;
    subtotal: number;
    duplicate: boolean;
  };
  revalidateOrders(result.order_id);
  return ok({
    orderId: result.order_id,
    orderNumber: result.order_number,
    kotNumber: result.kot_number,
    subtotal: result.subtotal,
    duplicate: result.duplicate,
  });
}

export async function sendOrderToKitchen(
  input: unknown,
): Promise<ActionResult<{ kotNumber: number | null }>> {
  const auth = await authorize("pos:use");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(sendToKitchenSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_order_to_kitchen", {
    p_order_id: parsed.data.orderId,
  });
  if (error) return failFromDb(error, "send_order_to_kitchen failed");

  revalidateOrders(parsed.data.orderId);
  return ok({ kotNumber: (data as { kot_number: number | null }).kot_number });
}

export async function cancelOrder(input: unknown): Promise<ActionResult<{ orderId: string }>> {
  const auth = await authorize("pos:use");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(cancelOrderSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: parsed.data.orderId,
    p_reason: parsed.data.reason,
  });
  if (error) return failFromDb(error, "cancel_order failed");

  revalidateOrders(parsed.data.orderId);
  return ok({ orderId: parsed.data.orderId });
}

export async function cancelOrderItem(input: unknown): Promise<ActionResult<{ orderId: string }>> {
  const auth = await authorize("orders:void_sent");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(cancelOrderItemSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_order_item", {
    p_item_id: parsed.data.itemId,
    p_reason: parsed.data.reason,
  });
  if (error) return failFromDb(error, "cancel_order_item failed");

  const orderId = (data as { order_id: string }).order_id;
  revalidateOrders(orderId);
  return ok({ orderId });
}
