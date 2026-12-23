import { describe, expect, it } from "vitest";

import { bpsToPercentString, onboardingSchema, settingsSchema } from "./schemas";

const validSettings = {
  name: "Spice Route Bistro",
  legalName: "",
  gstin: "29aabcs1234f1z5",
  phone: "+91 80 4000 1234",
  email: "",
  address: "",
  currency: "INR",
  timezone: "Asia/Kolkata",
  taxRatePercent: "5",
  serviceChargePercent: "2.5",
  invoicePrefix: "srb",
  receiptFooter: "  ",
};

describe("settingsSchema", () => {
  it("normalises input and converts percentages to basis points", () => {
    const result = settingsSchema.parse(validSettings);
    expect(result.gstin).toBe("29AABCS1234F1Z5");
    expect(result.invoicePrefix).toBe("SRB");
    expect(result.taxRatePercent).toBe(500);
    expect(result.serviceChargePercent).toBe(250);
    expect(result.legalName).toBeNull();
    expect(result.receiptFooter).toBeNull();
  });

  it.each([
    ["taxRatePercent", "101"],
    ["taxRatePercent", "-1"],
    ["taxRatePercent", "5.555"],
    ["taxRatePercent", "abc"],
    ["gstin", "29ABCDE1234F1X5"],
    ["phone", "call me"],
    ["email", "not-an-email"],
    ["invoicePrefix", "TOO-LONG-PREFIX"],
    ["currency", "XYZ"],
    ["name", "A"],
  ])("rejects invalid %s (%s)", (field, value) => {
    const result = settingsSchema.safeParse({ ...validSettings, [field]: value });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual([field]);
  });

  it("round-trips basis points back to a percent string", () => {
    expect(bpsToPercentString(500)).toBe("5");
    expect(bpsToPercentString(1250)).toBe("12.5");
    expect(bpsToPercentString(0)).toBe("0");
  });
});

describe("onboardingSchema", () => {
  it("accepts the minimal input", () => {
    const result = onboardingSchema.parse({
      name: "Tea Point",
      phone: "",
      address: "",
      gstin: "",
      taxRatePercent: "5",
      currency: "INR",
    });
    expect(result).toEqual({
      name: "Tea Point",
      phone: null,
      address: null,
      gstin: null,
      taxRatePercent: 500,
      currency: "INR",
    });
  });
});
