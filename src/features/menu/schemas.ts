import { z } from "zod";

import { parseMajorToMinor } from "@/lib/money";

export const MAX_PRICE_PAISE = 10_000_000;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const LOCAL_IMAGE = /^\/images\/menu\/[a-z0-9-]+\.(jpg|jpeg|png|webp)$/;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((v) => (v === "" ? null : v));

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required")
    .max(80, "Category name must be 80 characters or fewer"),
  description: optionalText(300, "Description"),
  sortOrder: z.coerce
    .number({ error: "Sort order must be a number" })
    .int("Sort order must be a whole number")
    .min(0, "Sort order cannot be negative")
    .max(999, "Sort order must be 999 or less"),
});

export const updateCategorySchema = categoryInputSchema.extend({ id: z.uuid() });

export const price = z
  .string()
  .trim()
  .min(1, "Price is required")
  .transform((value, ctx) => {
    const paise = parseMajorToMinor(value);
    if (paise === null) {
      ctx.addIssue({ code: "custom", message: "Enter a price like 249 or 249.50" });
      return z.NEVER;
    }
    if (paise > MAX_PRICE_PAISE) {
      ctx.addIssue({ code: "custom", message: "Price cannot exceed ₹1,00,000" });
      return z.NEVER;
    }
    return paise;
  });

/**
 * Image URLs are either bundled demo photos or files in this project's `menu-images` bucket.
 * The restaurant-folder check happens in the Server Action, which knows the active restaurant.
 */
export const imageUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) =>
      v === "" ||
      LOCAL_IMAGE.test(v) ||
      /^https:\/\/[^/]+\/storage\/v1\/object\/public\/menu-images\//.test(v),
    "Unsupported image location",
  )
  .transform((v) => (v === "" ? null : v));

export const menuItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Item name is required")
    .max(120, "Item name must be 120 characters or fewer"),
  description: optionalText(500, "Description"),
  categoryId: z.uuid({ error: "Choose a category" }),
  price,
  diet: z.enum(["veg", "non_veg"], { error: "Choose vegetarian or non-vegetarian" }),
  isAvailable: z.boolean(),
  sku: z
    .string()
    .trim()
    .max(40, "SKU must be 40 characters or fewer")
    .regex(/^[A-Za-z0-9-]*$/, "Use letters, digits and hyphens only")
    .transform((v) => (v === "" ? null : v.toUpperCase())),
  imageUrl,
});

export const updateMenuItemSchema = menuItemInputSchema.extend({ id: z.uuid() });

export const setAvailabilitySchema = z.object({ id: z.uuid(), isAvailable: z.boolean() });
export const setArchivedSchema = z.object({ id: z.uuid(), archived: z.boolean() });

export type CategoryFormValues = z.input<typeof categoryInputSchema>;
export type MenuItemFormValues = z.input<typeof menuItemInputSchema>;

export const MENU_STATUSES = ["active", "available", "unavailable", "archived"] as const;
export type MenuStatus = (typeof MENU_STATUSES)[number];

export const menuFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  category: z.uuid().optional().catch(undefined),
  status: z.enum(MENU_STATUSES).catch("active"),
  view: z.enum(["grid", "list"]).catch("grid"),
});

export type MenuFilters = z.infer<typeof menuFiltersSchema>;

export function isStorageUrlForRestaurant(url: string, supabaseUrl: string, restaurantId: string) {
  const prefix = `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/menu-images/${restaurantId}/`;
  return (
    url.startsWith(prefix) && /^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(url.slice(prefix.length))
  );
}

export function isAllowedImageUrl(url: string, supabaseUrl: string, restaurantId: string) {
  return LOCAL_IMAGE.test(url) || isStorageUrlForRestaurant(url, supabaseUrl, restaurantId);
}

/** Detects the real image type from the file's first bytes instead of trusting its name. */
export function sniffImageType(bytes: Uint8Array): (typeof IMAGE_TYPES)[number] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
