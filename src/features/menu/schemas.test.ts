import { describe, expect, it } from "vitest";

import {
  categoryInputSchema,
  isAllowedImageUrl,
  menuFiltersSchema,
  menuItemInputSchema,
  sniffImageType,
} from "./schemas";

const SUPABASE = "https://abcdefghijklmnopqrst.supabase.co";
const RID = "c1000000-0000-4000-8000-000000000001";
const OTHER = "a1000000-0000-4000-8000-000000000001";

const validItem = {
  name: "Paneer Tikka",
  description: "",
  categoryId: "5b2c2b6e-6f1a-4c43-9d1d-1f2f3e4d5c6b",
  price: "329",
  diet: "veg",
  isAvailable: true,
  sku: "uk-st01",
  imageUrl: "/images/menu/paneer-tikka.jpg",
};

describe("menuItemInputSchema", () => {
  it("converts rupees to paise and normalises fields", () => {
    const result = menuItemInputSchema.parse(validItem);
    expect(result.price).toBe(32900);
    expect(result.sku).toBe("UK-ST01");
    expect(result.description).toBeNull();
    expect(result.diet).toBe("veg");
  });

  it("accepts paise precision", () => {
    expect(menuItemInputSchema.parse({ ...validItem, price: "249.5" }).price).toBe(24950);
  });

  it.each([
    ["price", "abc"],
    ["price", "-10"],
    ["price", "12.345"],
    ["price", "100001"],
    ["price", ""],
    ["name", "  "],
    ["categoryId", "not-a-uuid"],
    ["diet", "vegan"],
    ["sku", "UK 01"],
    ["imageUrl", "https://evil.example.com/x.jpg"],
    ["imageUrl", "/images/menu/../../secret.jpg"],
  ])("rejects invalid %s (%s)", (field, value) => {
    const result = menuItemInputSchema.safeParse({ ...validItem, [field]: value });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual([field]);
  });
});

describe("categoryInputSchema", () => {
  it("coerces sort order and trims", () => {
    expect(
      categoryInputSchema.parse({ name: " Starters ", description: "", sortOrder: "3" }),
    ).toEqual({
      name: "Starters",
      description: null,
      sortOrder: 3,
    });
  });

  it("rejects bad sort orders", () => {
    expect(
      categoryInputSchema.safeParse({ name: "A", description: "", sortOrder: "-1" }).success,
    ).toBe(false);
    expect(
      categoryInputSchema.safeParse({ name: "A", description: "", sortOrder: "1.5" }).success,
    ).toBe(false);
  });
});

describe("isAllowedImageUrl", () => {
  it("allows bundled photos and this restaurant's storage folder only", () => {
    expect(isAllowedImageUrl("/images/menu/dal-makhani.jpg", SUPABASE, RID)).toBe(true);
    const own = `${SUPABASE}/storage/v1/object/public/menu-images/${RID}/0b6a3c2e-1111-4222-8333-944455556666.jpg`;
    expect(isAllowedImageUrl(own, SUPABASE, RID)).toBe(true);
    const foreign = own.replace(RID, OTHER);
    expect(isAllowedImageUrl(foreign, SUPABASE, RID)).toBe(false);
    expect(isAllowedImageUrl(`${own}?x=1`, SUPABASE, RID)).toBe(false);
    expect(
      isAllowedImageUrl(
        "https://other.supabase.co/storage/v1/object/public/menu-images/x.jpg",
        SUPABASE,
        RID,
      ),
    ).toBe(false);
  });
});

describe("sniffImageType", () => {
  it("detects JPEG, PNG and WebP by magic bytes", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image/png",
    );
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(sniffImageType(webp)).toBe("image/webp");
  });

  it("rejects other content even with an image extension", () => {
    expect(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });
});

describe("menuFiltersSchema", () => {
  it("falls back to safe defaults for unknown values", () => {
    expect(
      menuFiltersSchema.parse({ q: "  dal ", category: "x", status: "weird", view: "table" }),
    ).toEqual({
      q: "dal",
      category: undefined,
      status: "active",
      view: "grid",
    });
  });
});
