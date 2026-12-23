import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { can, type Permission, type Role } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_RESTAURANT_COOKIE = "df_active_restaurant";

export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string | null;
};

export type Membership = {
  restaurantId: string;
  restaurantName: string;
  role: Role;
};

export type AppContext = {
  user: SessionUser;
  membership: Membership;
  memberships: Membership[];
};

/**
 * Verified user for this request, or null. The JWT is ES256-signed, so getClaims() verifies it
 * locally against the project's JWKS without a database round trip.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error) {
    console.error("Failed to verify session", error.message);
    return null;
  }
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const fullName = claims.user_metadata?.full_name;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: typeof fullName === "string" && fullName.trim() ? fullName.trim() : null,
  };
});

export const getMemberships = cache(async (userId: string): Promise<Membership[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("restaurant_members")
    .select("role, restaurant_id, restaurants(name)")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Could not load restaurant memberships: ${error.message}`);

  return data.flatMap((row) =>
    row.restaurants
      ? [{ restaurantId: row.restaurant_id, restaurantName: row.restaurants.name, role: row.role }]
      : [],
  );
});

export const getAppContext = cache(async (): Promise<AppContext | null> => {
  const user = await getSessionUser();
  if (!user) return null;

  const memberships = await getMemberships(user.id);
  if (memberships.length === 0) return null;

  const cookieStore = await cookies();
  const preferred = cookieStore.get(ACTIVE_RESTAURANT_COOKIE)?.value;
  const membership = memberships.find((m) => m.restaurantId === preferred) ?? memberships[0]!;

  return { user, membership, memberships };
});

/** For pages: redirects to login, or onboarding when the user has no restaurant yet. */
export async function requireAppContext(): Promise<AppContext> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const context = await getAppContext();
  if (!context) redirect("/onboarding");
  return context;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export type AuthorizationResult = { ok: true; context: AppContext } | { ok: false; error: string };

/** For Server Actions: never redirects, returns a user-facing error instead. */
export async function authorize(permission: Permission): Promise<AuthorizationResult> {
  const context = await getAppContext();
  if (!context) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (!can(context.membership.role, permission)) {
    return { ok: false, error: "You do not have permission to perform this action." };
  }
  return { ok: true, context };
}
