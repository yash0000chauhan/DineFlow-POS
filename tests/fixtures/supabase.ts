import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { DEMO_ACCOUNTS, type DemoAccount, demoPassword } from "./demo";

/** Supabase client signed in as a demo account through the public API (RLS applies). */
export async function signedInClient(account: DemoAccount): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await client.auth.signInWithPassword({
    email: DEMO_ACCOUNTS[account],
    password: demoPassword(account),
  });
  if (error) throw new Error(`Sign-in failed for ${account}: ${error.message}`);
  return client;
}
