"use client";

import { UtensilsCrossed } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

/** Food photo with a neutral placeholder when there is no image or it fails to load. */
export function MenuImage({
  src,
  alt,
  sizes,
  className,
  priority = false,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && failedSrc !== src;

  return (
    <div className={cn("bg-muted relative overflow-hidden", className)}>
      {showImage ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div
          className="text-muted-foreground/60 flex size-full items-center justify-center"
          data-testid="menu-image-fallback"
        >
          <UtensilsCrossed className="size-1/4 max-h-10 max-w-10" aria-hidden />
          <span className="sr-only">No photo for {alt}</span>
        </div>
      )}
    </div>
  );
}
