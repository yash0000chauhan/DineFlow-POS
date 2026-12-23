"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { safeNextPath } from "@/lib/auth/redirect";
import { ACTIVE_RESTAURANT_COOKIE, getMemberships, getSessionUser } from "@/lib/auth/session";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import { loginSchema, signupSchema } from "./schemas";

function authErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case "invalid_credentials":
      return "Invalid email or password.";
    case "email_not_confirmed":
      return "Please confirm your email address before signing in. Check your inbox for the link.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "weak_password":
      return "That password is too weak. Choose a longer password with letters and numbers.";
    case "signup_disabled":
      return "New sign-ups are currently disabled.";
    default:
      return fallback;
  }
}

export async function signIn(
  input: unknown,
  next?: string | null,
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = parseInput(loginSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code !== "invalid_credentials")
      console.error("Sign-in failed", error.code, error.message);
    return fail(authErrorMessage(error.code, "Sign-in failed. Please try again."));
  }

  const { error: inviteError } = await supabase.rpc("accept_pending_invitations");
  if (inviteError) console.error("Failed to accept pending invitations", inviteError.message);

  return ok({ redirectTo: safeNextPath(next) });
}

export async function signUp(
  input: unknown,
): Promise<
  ActionResult<{ status: "confirm_email" } | { status: "signed_in"; redirectTo: string }>
> {
  const parsed = parseInput(signupSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/onboarding`,
    },
  });

  if (error) {
    console.error("Sign-up failed", error.code, error.message);
    return fail(authErrorMessage(error.code, "Could not create your account. Please try again."));
  }

  if (data.session) return ok({ status: "signed_in", redirectTo: "/onboarding" });
  return ok({ status: "confirm_email" });
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // Local scope: signing out of one terminal must not end sessions on the restaurant's other devices.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("Sign-out failed", error.message);

  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_RESTAURANT_COOKIE);
  redirect("/login");
}

const switchSchema = z.object({ restaurantId: z.uuid() });

export async function switchRestaurant(input: unknown): Promise<ActionResult<{ name: string }>> {
  const parsed = parseInput(switchSchema, input);
  if (!parsed.ok) return parsed.result;

  const user = await getSessionUser();
  if (!user) return fail("Your session has expired. Please sign in again.");

  const membership = (await getMemberships(user.id)).find(
    (m) => m.restaurantId === parsed.data.restaurantId,
  );
  if (!membership) return fail("You are not a member of that restaurant.");

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_RESTAURANT_COOKIE, membership.restaurantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  return ok({ name: membership.restaurantName });
}
