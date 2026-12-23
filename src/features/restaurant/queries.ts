import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function getRestaurant(restaurantId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("restaurants")
    .select(
      "id, name, legal_name, gstin, phone, email, address, currency, timezone, tax_rate_bps, service_charge_bps, invoice_prefix, receipt_footer, updated_at",
    )
    .eq("id", restaurantId)
    .single();

  if (error) throw new Error(`Could not load restaurant settings: ${error.message}`);
  return data;
}

export type RestaurantSettings = Awaited<ReturnType<typeof getRestaurant>>;
