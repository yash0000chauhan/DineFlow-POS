import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

export function KpiCard({
  label,
  value,
  detail,
  icon: Icon,
  testId,
}: {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  testId?: string;
}) {
  return (
    <Card className="gap-3" data-testid={testId}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardDescription className="font-medium">{label}</CardDescription>
        <span className="bg-accent text-primary flex size-8 items-center justify-center rounded-lg">
          <Icon className="size-4" aria-hidden />
        </span>
      </CardHeader>
      <CardContent>
        <p
          className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl"
          data-slot="kpi-value"
        >
          {value}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">{detail}</p>
      </CardContent>
    </Card>
  );
}
