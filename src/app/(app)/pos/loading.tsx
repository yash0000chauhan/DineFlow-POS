import { Skeleton } from "@/components/ui/skeleton";

export default function PosLoading() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
      aria-busy="true"
      aria-label="Loading POS"
    >
      <div className="space-y-4">
        <Skeleton className="h-11 w-full" />
        <div className="flex gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-xl" />
          ))}
        </div>
      </div>
      <Skeleton className="hidden h-[70vh] rounded-xl lg:block" />
    </div>
  );
}
