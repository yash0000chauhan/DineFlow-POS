"use client";

import { Search, SearchX, X } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MenuImage } from "@/features/menu/components/menu-image";
import { VegMark } from "@/features/menu/components/veg-mark";
import type { PosCategory, PosMenuItem } from "@/features/orders/queries";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export function MenuPanel({
  categories,
  items,
  currency,
  quantities,
  onAdd,
}: {
  categories: PosCategory[];
  items: PosMenuItem[];
  currency: string;
  quantities: Map<string, number>;
  onAdd: (item: PosMenuItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!category || i.categoryId === category) && (!term || i.name.toLowerCase().includes(term)),
    );
  }, [items, query, category]);

  return (
    <section aria-label="Menu" className="flex min-w-0 flex-col gap-4">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dishes…"
          aria-label="Search dishes"
          className="h-11 pr-10 pl-9 text-base"
          maxLength={60}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded"
            aria-label="Clear search"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      <div
        role="group"
        aria-label="Categories"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        <CategoryButton active={category === null} onClick={() => setCategory(null)}>
          All
        </CategoryButton>
        {categories.map((c) => (
          <CategoryButton key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
            {c.name}
          </CategoryButton>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No dishes found"
          description="Try a different search or category."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setQuery("");
                setCategory(null);
              }}
            >
              Show all dishes
            </Button>
          }
        />
      ) : (
        <ul
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
          data-testid="pos-menu"
        >
          {visible.map((item, index) => {
            const inCart = quantities.get(item.id) ?? 0;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!item.isAvailable}
                  onClick={() => onAdd(item)}
                  aria-label={item.isAvailable ? `Add ${item.name}` : `${item.name} (sold out)`}
                  className={cn(
                    "group bg-card flex h-full w-full flex-col overflow-hidden rounded-xl border text-left transition-colors",
                    "focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none",
                    item.isAvailable
                      ? "hover:border-primary/60 active:scale-[0.99]"
                      : "cursor-not-allowed opacity-60",
                    inCart > 0 && "border-primary ring-primary ring-1",
                  )}
                >
                  <div className="relative">
                    <MenuImage
                      src={item.imageUrl}
                      alt={item.name}
                      sizes="(min-width: 1536px) 15vw, (min-width: 1280px) 20vw, (min-width: 640px) 30vw, 50vw"
                      className="aspect-[4/3] w-full"
                      priority={index < 6}
                    />
                    {!item.isAvailable ? (
                      <span className="bg-foreground/75 text-background absolute inset-x-0 bottom-0 py-1 text-center text-xs font-semibold">
                        Sold out
                      </span>
                    ) : null}
                    {inCart > 0 ? (
                      <span
                        className="bg-primary text-primary-foreground absolute top-2 right-2 flex size-7 items-center justify-center rounded-full text-sm font-semibold"
                        aria-label={`${inCart} in order`}
                      >
                        {inCart}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <span className="flex items-start gap-1.5">
                      <VegMark isVeg={item.isVeg} className="mt-0.5" />
                      <span className="line-clamp-2 text-sm leading-snug font-medium">
                        {item.name}
                      </span>
                    </span>
                    <span className="mt-auto text-sm font-semibold tabular-nums">
                      {formatMoney(item.price, currency)}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CategoryButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "default" : "outline"}
      aria-pressed={active}
      onClick={onClick}
      className="h-10 shrink-0 rounded-full px-4"
    >
      {children}
    </Button>
  );
}
