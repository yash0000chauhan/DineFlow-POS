import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";

import { safeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

/** Completes email confirmation links (PKCE `code` or `token_hash`) and starts a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"), "/onboarding");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let errorMessage: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) errorMessage = error.message;
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) errorMessage = error.message;
  } else {
    errorMessage = "Missing confirmation parameters";
  }

  if (errorMessage) {
    console.error("Auth callback failed", errorMessage);
    const url = new URL("/login", origin);
    url.searchParams.set("error", "confirmation_failed");
    return NextResponse.redirect(url);
  }

  const { error: inviteError } = await supabase.rpc("accept_pending_invitations");
  if (inviteError) console.error("Failed to accept pending invitations", inviteError.message);

  return NextResponse.redirect(new URL(next, origin));
}
