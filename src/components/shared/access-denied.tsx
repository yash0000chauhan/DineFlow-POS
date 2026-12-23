import { ShieldAlert } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ROLE_LABEL, type Role } from "@/lib/auth/permissions";

export function AccessDenied({ role }: { role: Role }) {
  return (
    <div className="bg-card mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border px-6 py-12 text-center">
      <span className="bg-accent text-accent-foreground flex size-11 items-center justify-center rounded-full">
        <ShieldAlert className="size-5" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold">You don&apos;t have access to this page</h1>
      <p className="text-muted-foreground text-sm">
        Your role is <strong>{ROLE_LABEL[role]}</strong>. Ask an owner or manager if you need
        access.
      </p>
      <Button asChild variant="outline">
        <Link href="/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
