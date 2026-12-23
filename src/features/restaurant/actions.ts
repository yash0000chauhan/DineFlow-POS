"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { ACTIVE_RESTAURANT_COOKIE, authorize, getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { onboardingSchema, settingsSchema } from "./schemas";

function databaseErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case "23514":
      return "Some values are not valid. Please review the form.";
    case "23505":
      return "A record with these details already exists.";
    case "P0001":
      return "You have reached the maximum number of restaurants for one account.";
    case "28000":
    case "42501":
      return "You do not have permission to perform this action.";
    default:
      return fallback;
  }
}

export async function createRestaurant(
  input: unknown,
): Promise<ActionResult<{ redirectTo: string }>> {
  const user = await getSessionUser();
  if (!user) return fail("Your session has expired. Please sign in again.");

  const parsed = parseInput(onboardingSchema, input);
  if (!parsed.ok) return parsed.result;
  const values = parsed.data;

  const supabase = await createClient();
  const { data: restaurantId, error } = await supabase.rpc("create_restaurant", {
    p_name: values.name,
    p_phone: values.phone ?? undefined,
    p_address: values.address ?? undefined,
    p_gstin: values.gstin ?? undefined,
    p_tax_rate_bps: values.taxRatePercent,
    p_currency: values.currency,
  });

  if (error || !restaurantId) {
    console.error("create_restaurant failed", error?.code, error?.message);
    return fail(
      databaseErrorMessage(error?.code, "Could not create the restaurant. Please try again."),
    );
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_RESTAURANT_COOKIE, restaurantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  return ok({ redirectTo: "/dashboard" });
}

export async function updateRestaurantSettings(
  input: unknown,
): Promise<ActionResult<{ name: string }>> {
  const auth = await authorize("settings:edit");
  if (!auth.ok) return fail(auth.error);

  const parsed = parseInput(settingsSchema, input);
  if (!parsed.ok) return parsed.result;
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("restaurants")
    .update({
      name: v.name,
      legal_name: v.legalName,
      gstin: v.gstin,
      phone: v.phone,
      email: v.email,
      address: v.address,
      currency: v.currency,
      timezone: v.timezone,
      tax_rate_bps: v.taxRatePercent,
      service_charge_bps: v.serviceChargePercent,
      invoice_prefix: v.invoicePrefix,
      receipt_footer: v.receiptFooter,
    })
    .eq("id", auth.context.membership.restaurantId)
    .select("name")
    .maybeSingle();

  if (error) {
    console.error("Updating restaurant settings failed", error.code, error.message);
    return fail(databaseErrorMessage(error.code, "Could not save settings. Please try again."));
  }
  if (!data) return fail("You do not have permission to change these settings.");

  revalidatePath("/", "layout");
  return ok({ name: data.name });
}
