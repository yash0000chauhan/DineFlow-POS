import { z } from "zod";

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"] as const;

export const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "UTC",
] as const;

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((value) => (value === "" ? null : value));

const restaurantName = z
  .string()
  .trim()
  .min(2, "Restaurant name must be at least 2 characters")
  .max(120, "Restaurant name must be 120 characters or fewer");

const phone = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\+?[0-9 ()-]{6,20}$/.test(v), "Enter a valid phone number")
  .transform((v) => (v === "" ? null : v));

const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || GSTIN_PATTERN.test(v), "Enter a valid 15-character GSTIN")
  .transform((v) => (v === "" ? null : v));

const contactEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address")
  .transform((v) => (v === "" ? null : v));

/** Percent entered by a person (e.g. "5" or "2.5") → integer basis points (500, 250). */
const percentToBps = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .max(100, `${label} cannot exceed 100%`)
    .refine(
      (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9,
      `${label} can have at most 2 decimal places`,
    )
    .transform((v) => Math.round(v * 100));

export const onboardingSchema = z.object({
  name: restaurantName,
  phone,
  address: optionalText(500, "Address"),
  gstin,
  taxRatePercent: percentToBps("Tax rate"),
  currency: z.enum(CURRENCIES, { error: "Choose a supported currency" }),
});

export const settingsSchema = z.object({
  name: restaurantName,
  legalName: optionalText(160, "Legal name"),
  gstin,
  phone,
  email: contactEmail,
  address: optionalText(500, "Address"),
  currency: z.enum(CURRENCIES, { error: "Choose a supported currency" }),
  timezone: z.enum(TIMEZONES, { error: "Choose a supported time zone" }),
  taxRatePercent: percentToBps("Tax rate"),
  serviceChargePercent: percentToBps("Service charge"),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,10}$/, "Use 1–10 letters, digits or hyphens"),
  receiptFooter: optionalText(300, "Receipt footer"),
});

export type OnboardingFormValues = z.input<typeof onboardingSchema>;
export type OnboardingValues = z.output<typeof onboardingSchema>;
export type SettingsFormValues = z.input<typeof settingsSchema>;
export type SettingsValues = z.output<typeof settingsSchema>;

export function bpsToPercentString(bps: number): string {
  return String(bps / 100);
}
