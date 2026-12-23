"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground max-w-sm">
        An unexpected error occurred. {error.digest ? `Reference: ${error.digest}` : null}
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
