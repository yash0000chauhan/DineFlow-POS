import type { NextRequest } from "next/server";

import { salesCsv } from "@/features/reports/csv";
import { allReportInvoices, getSalesReport } from "@/features/reports/queries";
import { csvQuerySchema, daysBetween, MAX_RANGE_DAYS } from "@/features/reports/schemas";
import { authorize } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await authorize("reports:view");
  if (!auth.ok) {
    const status = auth.error.includes("session") ? 401 : 403;
    return Response.json({ error: auth.error }, { status, headers: PRIVATE });
  }
  const parsed = csvQuerySchema.safeParse({
    from: request.nextUrl.searchParams.get("from"),
    to: request.nextUrl.searchParams.get("to"),
  });
  if (
    !parsed.success ||
    parsed.data.to < parsed.data.from ||
    daysBetween(parsed.data.from, parsed.data.to) >= MAX_RANGE_DAYS
  ) {
    return Response.json(
      { error: "Choose a valid date range of at most one year." },
      { status: 400, headers: PRIVATE },
    );
  }

  try {
    const restaurantId = auth.context.membership.restaurantId;
    const { from, to } = parsed.data;
    const report = await getSalesReport(restaurantId, from, to);
    const rows = await allReportInvoices(restaurantId, report.range.start, report.range.end);
    return new Response(salesCsv(rows, report.range.timezone), {
      headers: {
        ...PRIVATE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sales-${from}-to-${to}.csv"`,
      },
    });
  } catch (error) {
    console.error("Sales CSV export failed", error);
    return Response.json(
      { error: "The report could not be exported. Please try again." },
      { status: 500, headers: PRIVATE },
    );
  }
}
