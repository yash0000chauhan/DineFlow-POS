import { CircleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function BackendNotConfigured() {
  return (
    <Alert>
      <CircleAlert className="size-4" aria-hidden />
      <AlertTitle>Backend not configured</AlertTitle>
      <AlertDescription>
        Copy <code className="font-mono">.env.example</code> to{" "}
        <code className="font-mono">.env.local</code> and set the Supabase URL and publishable key,
        then restart the server.
      </AlertDescription>
    </Alert>
  );
}
