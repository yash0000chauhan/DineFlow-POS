import { CheckCircle2, ChefHat, CircleAlert, Database } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_NAME, APP_VERSION } from "@/lib/constants";
import { readPublicEnv } from "@/lib/env";
import { MODULES, type ModulePriority } from "@/lib/modules";
import { cn } from "@/lib/utils";

const PRIORITY_LABEL: Record<ModulePriority, string> = {
  P0: "Core",
  P1: "Operations",
  P2: "Intelligence",
};

const STATUS_LABEL = { planned: "Planned", in_progress: "In progress", done: "Live" } as const;

export default function HomePage() {
  const env = readPublicEnv();
  const priorities: ModulePriority[] = ["P0", "P1", "P2"];

  return (
    <div className="min-h-dvh">
      <header className="bg-card border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg">
              <ChefHat className="size-5" aria-hidden />
            </span>
            <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
          </div>
          <Badge variant="outline" className="font-mono">
            v{APP_VERSION}
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <section className="space-y-3">
          <Badge className="bg-accent text-accent-foreground">Foundation build</Badge>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Restaurant billing and operations, in one flow.
          </h1>
          <p className="text-muted-foreground max-w-2xl">
            The project foundation is in place. Feature modules are delivered phase by phase and
            appear in the application navigation only once they are complete and tested.
          </p>
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="text-muted-foreground size-4" aria-hidden />
              Backend configuration
            </CardTitle>
            <CardDescription>
              Supabase connection settings read from the environment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {env.ok ? (
              <p className="text-success flex items-center gap-2 text-sm" data-testid="env-status">
                <CheckCircle2 className="size-4" aria-hidden />
                Supabase environment variables are configured.
              </p>
            ) : (
              <div className="space-y-2" data-testid="env-status">
                <p className="text-warning flex items-center gap-2 text-sm font-medium">
                  <CircleAlert className="size-4" aria-hidden />
                  Supabase is not configured yet.
                </p>
                <p className="text-muted-foreground text-sm">
                  Copy <code className="font-mono">.env.example</code> to{" "}
                  <code className="font-mono">.env.local</code> and set the project URL and
                  publishable key.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <section className="space-y-6" aria-labelledby="modules-heading">
          <h2 id="modules-heading" className="text-xl font-semibold tracking-tight">
            Module roadmap
          </h2>
          {priorities.map((priority) => (
            <div key={priority} className="space-y-3">
              <h3 className="text-muted-foreground text-sm font-medium">
                {priority} · {PRIORITY_LABEL[priority]}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {MODULES.filter((mod) => mod.priority === priority).map((mod) => (
                  <li
                    key={mod.key}
                    className="bg-card flex items-center justify-between gap-3 rounded-lg border px-4 py-3"
                  >
                    <span className="flex items-center gap-3 text-sm font-medium">
                      <mod.icon className="text-primary size-4" aria-hidden />
                      {mod.name}
                    </span>
                    <Badge
                      variant="secondary"
                      className={cn(mod.status === "done" && "bg-success text-success-foreground")}
                    >
                      {STATUS_LABEL[mod.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
