import { NextResponse } from "next/server";

import { APP_NAME, APP_VERSION } from "@/lib/constants";
import { readPublicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

type SupabaseStatus = "not_configured" | "reachable" | "unreachable";

async function checkSupabase(): Promise<SupabaseStatus> {
  const result = readPublicEnv();
  if (!result.ok) return "not_configured";

  try {
    const response = await fetch(`${result.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: result.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    return response.ok ? "reachable" : "unreachable";
  } catch (error) {
    console.error("Supabase health check failed", error);
    return "unreachable";
  }
}

export async function GET() {
  const supabase = await checkSupabase();
  const healthy = supabase === "reachable";

  return NextResponse.json(
    {
      app: APP_NAME,
      version: APP_VERSION,
      status: healthy ? "ok" : "degraded",
      checks: { supabase },
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
