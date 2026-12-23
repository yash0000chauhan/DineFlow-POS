"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";

import { setMenuItemAvailability } from "../actions";

export function AvailabilitySwitch({
  id,
  name,
  isAvailable,
}: {
  id: string;
  name: string;
  isAvailable: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(isAvailable);

  function toggle(next: boolean) {
    startTransition(async () => {
      setOptimistic(next);
      const result = await setMenuItemAvailability({ id, isAvailable: next });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${name} marked ${next ? "available" : "unavailable"}`);
    });
  }

  return (
    <label className="text-muted-foreground flex cursor-pointer items-center gap-2 text-xs font-medium">
      <Switch
        checked={optimistic}
        onCheckedChange={toggle}
        disabled={pending}
        aria-label={`${name} available`}
      />
      <span className={optimistic ? "text-success" : undefined}>
        {optimistic ? "Available" : "Sold out"}
      </span>
    </label>
  );
}
