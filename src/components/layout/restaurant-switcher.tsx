"use client";

import { Check, ChevronsUpDown, Loader2, Plus, Store } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchRestaurant } from "@/features/auth/actions";
import { ROLE_LABEL, type Role } from "@/lib/auth/permissions";
import { clearCartStorage } from "@/stores/cart-store";

type Option = { restaurantId: string; restaurantName: string; role: Role };

export function RestaurantSwitcher({ activeId, options }: { activeId: string; options: Option[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = options.find((o) => o.restaurantId === activeId);

  function select(id: string) {
    if (id === activeId) return;
    startTransition(async () => {
      const result = await switchRestaurant({ restaurantId: id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      clearCartStorage();
      toast.success(`Switched to ${result.data.name}`);
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="h-10 max-w-[16rem] justify-between gap-2"
          disabled={pending}
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Store className="text-muted-foreground size-4" aria-hidden />
          )}
          <span className="truncate">{active?.restaurantName ?? "Select restaurant"}</span>
          <ChevronsUpDown className="text-muted-foreground size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Your restaurants</DropdownMenuLabel>
        {options.map((option) => (
          <DropdownMenuItem key={option.restaurantId} onSelect={() => select(option.restaurantId)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{option.restaurantName}</span>
              <span className="text-muted-foreground block text-xs">{ROLE_LABEL[option.role]}</span>
            </span>
            {option.restaurantId === activeId ? (
              <Check className="text-primary size-4" aria-hidden />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding?new=1">
            <Plus className="size-4" aria-hidden />
            Add a restaurant
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
