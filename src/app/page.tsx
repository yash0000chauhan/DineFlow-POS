import { redirect } from "next/navigation";

import { getSessionUser } from "@/lib/auth/session";
import { readPublicEnv } from "@/lib/env";

export default async function RootPage() {
  const user = readPublicEnv().ok ? await getSessionUser() : null;
  redirect(user ? "/dashboard" : "/login");
}
