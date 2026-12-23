"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { authorize } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { setTableActiveSchema, tableInputSchema, updateTableSchema } from "./schemas";

function revalidateTables() {
  revalidatePath("/tables");
  revalidatePath("/pos");
  revalidatePath("/dashboard");
}

function tableFailure(
  error: { code?: string; message: string },
  context: string,
): ActionResult<never> {
  console.error(context, error.code, error.message);
  if (error.code === "23505") {
    const message = "A table with this name already exists.";
    return fail(message, { label: [message] });
  }
  if (error.message === "table_occupied") {
    return fail("This table has an active order. Close or move the order before deactivating it.");
  }
  if (error.code === "42501") return fail("You do not have permission to manage tables.");
  if (error.code === "23514") return fail("Some values are not valid. Please review the form.");
  return fail("Could not save the table. Please try again.");
}

export async function createTable(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("tables:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(tableInputSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dining_tables")
    .insert({
      restaurant_id: auth.context.membership.restaurantId,
      label: parsed.data.label,
      area: parsed.data.area,
      capacity: parsed.data.capacity,
      sort_order: parsed.data.sortOrder,
    })
    .select("id")
    .single();
  if (error) return tableFailure(error, "createTable failed");

  revalidateTables();
  return ok({ id: data.id });
}

export async function updateTable(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("tables:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(updateTableSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dining_tables")
    .update({
      label: parsed.data.label,
      area: parsed.data.area,
      capacity: parsed.data.capacity,
      sort_order: parsed.data.sortOrder,
    })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return tableFailure(error, "updateTable failed");
  if (!data) return fail("Table not found.");

  revalidateTables();
  return ok({ id: data.id });
}

/** Deactivating hides a table from new orders; the database refuses while it has an active order. */
export async function setTableActive(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("tables:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(setTableActiveSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dining_tables")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return tableFailure(error, "setTableActive failed");
  if (!data) return fail("Table not found.");

  revalidateTables();
  return ok({ id: data.id });
}
