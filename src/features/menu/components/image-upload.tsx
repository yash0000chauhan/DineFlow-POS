"use client";

import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { uploadMenuImage } from "../actions";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "../schemas";
import { MenuImage } from "./menu-image";

export function ImageUpload({
  value,
  alt,
  onChange,
  error,
}: {
  value: string;
  alt: string;
  onChange: (url: string) => void;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number])) {
      toast.error("Only JPEG, PNG and WebP images are supported.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Images must be 2 MB or smaller.");
      return;
    }
    const formData = new FormData();
    formData.set("file", file);
    startTransition(async () => {
      const result = await uploadMenuImage(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onChange(result.data.url);
      toast.success("Photo uploaded");
    });
  }

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">Photo</span>
      <div className="flex items-center gap-4">
        <MenuImage
          src={value || null}
          alt={alt || "Menu item"}
          sizes="96px"
          className="size-24 shrink-0 rounded-lg border"
        />
        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            className="sr-only"
            aria-label="Upload photo"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => inputRef.current?.click()}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="size-4" aria-hidden />
            )}
            {value ? "Replace photo" : "Upload photo"}
          </Button>
          {value ? (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => onChange("")}>
              <Trash2 className="size-4" aria-hidden />
              Remove photo
            </Button>
          ) : null}
          <p className="text-muted-foreground text-xs">JPEG, PNG or WebP, up to 2 MB.</p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
