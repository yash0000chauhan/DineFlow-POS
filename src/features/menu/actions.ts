"use server";

import { revalidatePath } from "next/cache";

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { authorize } from "@/lib/auth/session";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { parseInput } from "@/lib/validation";

import {
  categoryInputSchema,
  isAllowedImageUrl,
  MAX_IMAGE_BYTES,
  menuItemInputSchema,
  setArchivedSchema,
  setAvailabilitySchema,
  sniffImageType,
  updateCategorySchema,
  updateMenuItemSchema,
} from "./schemas";

type SupabaseError = { code?: string; message: string } | null;

function revalidateMenu() {
  revalidatePath("/menu");
  revalidatePath("/dashboard");
}

function dbFailure(
  error: SupabaseError,
  context: string,
  duplicateField?: string,
): ActionResult<never> {
  console.error(context, error?.code, error?.message);
  if (error?.code === "23505" && duplicateField) {
    const message =
      duplicateField === "sku"
        ? "Another item already uses this SKU."
        : duplicateField === "name"
          ? "This name is already used here."
          : "This already exists.";
    return fail(message, { [duplicateField]: [message] });
  }
  if (error?.code === "42501") return fail("You do not have permission to change the menu.");
  if (error?.code === "23514") return fail("Some values are not valid. Please review the form.");
  return fail("Could not save the menu change. Please try again.");
}

function duplicateFieldFor(error: SupabaseError): string | undefined {
  if (error?.code !== "23505") return undefined;
  return error.message.includes("sku") ? "sku" : "name";
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function createCategory(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(categoryInputSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .insert({
      restaurant_id: auth.context.membership.restaurantId,
      name: parsed.data.name,
      description: parsed.data.description,
      sort_order: parsed.data.sortOrder,
    })
    .select("id")
    .single();
  if (error) return dbFailure(error, "createCategory failed", "name");

  revalidateMenu();
  return ok({ id: data.id });
}

export async function updateCategory(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(updateCategorySchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .update({
      name: parsed.data.name,
      description: parsed.data.description,
      sort_order: parsed.data.sortOrder,
    })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure(error, "updateCategory failed", "name");
  if (!data) return fail("Category not found.");

  revalidateMenu();
  return ok({ id: data.id });
}

/** Archiving hides a category and its items from ordering; nothing is deleted. */
export async function setCategoryArchived(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(setArchivedSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .update({ is_active: !parsed.data.archived })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure(error, "setCategoryArchived failed");
  if (!data) return fail("Category not found.");

  revalidateMenu();
  return ok({ id: data.id });
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

async function assertActiveCategory(
  restaurantId: string,
  categoryId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .select("is_active")
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (error) {
    console.error("Category lookup failed", error.message);
    return "Could not verify the category. Please try again.";
  }
  if (!data) return "Choose a category from this menu.";
  if (!data.is_active) return "This category is archived. Restore it or choose another category.";
  return null;
}

function imageUrlError(url: string | null, restaurantId: string): string | null {
  if (url === null) return null;
  return isAllowedImageUrl(url, getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, restaurantId)
    ? null
    : "Upload the photo again; this image location is not allowed.";
}

export async function createMenuItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(menuItemInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const v = parsed.data;
  const restaurantId = auth.context.membership.restaurantId;

  const categoryError = await assertActiveCategory(restaurantId, v.categoryId);
  if (categoryError) return fail(categoryError, { categoryId: [categoryError] });
  const imageError = imageUrlError(v.imageUrl, restaurantId);
  if (imageError) return fail(imageError, { imageUrl: [imageError] });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .insert({
      restaurant_id: restaurantId,
      category_id: v.categoryId,
      name: v.name,
      description: v.description,
      price: v.price,
      is_veg: v.diet === "veg",
      is_available: v.isAvailable,
      sku: v.sku,
      image_url: v.imageUrl,
    })
    .select("id")
    .single();
  if (error) return dbFailure(error, "createMenuItem failed", duplicateFieldFor(error));

  revalidateMenu();
  return ok({ id: data.id });
}

export async function updateMenuItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(updateMenuItemSchema, input);
  if (!parsed.ok) return parsed.result;
  const v = parsed.data;
  const restaurantId = auth.context.membership.restaurantId;

  const categoryError = await assertActiveCategory(restaurantId, v.categoryId);
  if (categoryError) return fail(categoryError, { categoryId: [categoryError] });
  const imageError = imageUrlError(v.imageUrl, restaurantId);
  if (imageError) return fail(imageError, { imageUrl: [imageError] });

  // Past orders and invoices keep their own price snapshots, so changing the price here
  // only affects new orders.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .update({
      category_id: v.categoryId,
      name: v.name,
      description: v.description,
      price: v.price,
      is_veg: v.diet === "veg",
      is_available: v.isAvailable,
      sku: v.sku,
      image_url: v.imageUrl,
    })
    .eq("id", v.id)
    .eq("restaurant_id", restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure(error, "updateMenuItem failed", duplicateFieldFor(error));
  if (!data) return fail("Menu item not found.");

  revalidateMenu();
  return ok({ id: data.id });
}

export async function setMenuItemAvailability(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(setAvailabilitySchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .update({ is_available: parsed.data.isAvailable })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure(error, "setMenuItemAvailability failed");
  if (!data) return fail("Menu item not found.");

  revalidateMenu();
  return ok({ id: data.id });
}

export async function setMenuItemArchived(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);
  const parsed = parseInput(setArchivedSchema, input);
  if (!parsed.ok) return parsed.result;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .update({ archived_at: parsed.data.archived ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .eq("restaurant_id", auth.context.membership.restaurantId)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure(error, "setMenuItemArchived failed");
  if (!data) return fail("Menu item not found.");

  revalidateMenu();
  return ok({ id: data.id });
}

// ---------------------------------------------------------------------------
// Image upload
// ---------------------------------------------------------------------------

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export async function uploadMenuImage(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const auth = await authorize("menu:manage");
  if (!auth.ok) return fail(auth.error);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose an image to upload.");
  if (file.size > MAX_IMAGE_BYTES) return fail("Images must be 2 MB or smaller.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) return fail("Only JPEG, PNG and WebP images are supported.");

  const restaurantId = auth.context.membership.restaurantId;
  const path = `${restaurantId}/${crypto.randomUUID()}.${EXTENSION[type]}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from("menu-images")
    .upload(path, bytes, { contentType: type, upsert: false, cacheControl: "31536000" });
  if (error) {
    console.error("uploadMenuImage failed", error.message);
    return fail("Could not upload the image. Please try again.");
  }

  const { data } = supabase.storage.from("menu-images").getPublicUrl(path);
  return ok({ url: data.publicUrl });
}
