import { describe, expect, it } from "vitest";

import { csvCell, rupees, SALES_CSV_HEADER, salesCsv } from "./csv";
import { addDays, localDate, reportFilterSchema, reportHref, resolveRange } from "./schemas";

const NOW = new Date("2026-12-24T20:00:00Z"); // 25 Dec, 01:30 in Kolkata

describe("report ranges", () => {
  it("uses the restaurant's calendar day", () => {
    expect(localDate(NOW, "Asia/Kolkata")).toBe("2026-12-25");
    expect(localDate(NOW, "UTC")).toBe("2026-12-24");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("resolves presets to inclusive local dates", () => {
    const tz = "Asia/Kolkata";
    const range = (preset: string) => resolveRange(reportFilterSchema.parse({ preset }), NOW, tz);
    expect(range("today")).toMatchObject({ ok: true, from: "2026-12-25", to: "2026-12-25" });
    expect(range("yesterday")).toMatchObject({ from: "2026-12-24", to: "2026-12-24" });
    expect(range("7d")).toMatchObject({ from: "2026-12-19", to: "2026-12-25" });
    expect(range("30d")).toMatchObject({ from: "2026-11-26", to: "2026-12-25" });
    expect(range("nonsense")).toMatchObject({ preset: "30d" });
  });

  it("validates custom ranges", () => {
    const custom = (from?: string, to?: string) =>
      resolveRange(reportFilterSchema.parse({ preset: "custom", from, to }), NOW, "UTC");
    expect(custom("2026-12-01", "2026-12-10")).toEqual({
      ok: true,
      preset: "custom",
      from: "2026-12-01",
      to: "2026-12-10",
    });
    expect(custom("2026-12-10", "2026-12-01")).toMatchObject({ ok: false });
    expect(custom("2025-01-01", "2026-12-01")).toMatchObject({ ok: false });
    expect(custom("2026-02-30", "2026-03-01")).toMatchObject({ ok: false, from: undefined });
    expect(custom()).toMatchObject({ ok: false });
    expect(reportHref({ preset: "custom", from: "2026-12-01", to: "2026-12-10" }, 2)).toBe(
      "/reports?preset=custom&from=2026-12-01&to=2026-12-10&page=2",
    );
    expect(reportHref({ preset: "30d" })).toBe("/reports");
  });
});

describe("sales CSV", () => {
  it("escapes quotes, commas and line breaks and neutralises formulas", () => {
    expect(csvCell('Paneer "Special", large')).toBe('"Paneer ""Special"", large"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+91 98765")).toBe("'+91 98765");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });

  it("writes paise as exact rupee amounts", () => {
    expect(rupees(94500)).toBe("945.00");
    expect(rupees(5)).toBe("0.05");
    expect(rupees(123456789)).toBe("1234567.89");
  });

  it("puts each payment method in its own column", () => {
    const csv = salesCsv(
      [
        {
          invoiceNumber: "INV-000001",
          issuedAt: "2026-12-24T06:00:00Z",
          orderNumber: 12,
          orderType: "dine_in",
          table: "=T1",
          subtotal: 100000,
          discount: 10000,
          serviceCharge: 0,
          tax: 4500,
          total: 94500,
          payments: [
            { method: "cash", amount: 50000 },
            { method: "upi", amount: 44500 },
          ],
        },
      ],
      "Asia/Kolkata",
    );
    const [header, row] = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(header).toBe(SALES_CSV_HEADER.join(","));
    expect(row).toBe(
      "INV-000001,2026-12-24 11:30,12,dine_in,'=T1,1000.00,100.00,0.00,45.00,945.00,500.00,445.00,0.00,0.00",
    );
  });
});
