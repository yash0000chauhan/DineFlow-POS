import { cn } from "@/lib/utils";

/** FSSAI-style food mark: green square with dot (veg), red square with triangle (non-veg). */
export function VegMark({ isVeg, className }: { isVeg: boolean; className?: string }) {
  const label = isVeg ? "Vegetarian" : "Non-vegetarian";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
        isVeg ? "border-success" : "border-destructive",
        className,
      )}
    >
      {isVeg ? (
        <span className="bg-success size-2 rounded-full" />
      ) : (
        <span className="border-b-destructive size-0 border-x-[4px] border-b-[7px] border-x-transparent" />
      )}
    </span>
  );
}
