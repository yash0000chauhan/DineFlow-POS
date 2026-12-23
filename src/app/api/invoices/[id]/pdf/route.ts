import type { NextRequest } from "next/server";
import { z } from "zod";

import { buildInvoicePdf, invoicePdfFileName } from "@/features/billing/invoice-pdf";
import { getInvoice } from "@/features/billing/queries";
import { getRestaurant } from "@/features/restaurant/queries";
import { authorize } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest, ctx: RouteContext<"/api/invoices/[id]/pdf">) {
  const auth = await authorize("invoices:view");
  if (!auth.ok) {
    const status = auth.error.includes("session") ? 401 : 403;
    return Response.json({ error: auth.error }, { status, headers: PRIVATE });
  }
  const id = z.uuid().safeParse((await ctx.params).id);
  if (!id.success)
    return Response.json({ error: "Invoice not found" }, { status: 404, headers: PRIVATE });

  try {
    const restaurantId = auth.context.membership.restaurantId;
    const restaurant = await getRestaurant(restaurantId);
    const invoice = await getInvoice(restaurantId, id.data, {
      currency: restaurant.currency,
      timeZone: restaurant.timezone,
    });
    if (!invoice) {
      return Response.json({ error: "Invoice not found" }, { status: 404, headers: PRIVATE });
    }

    const pdf = buildInvoicePdf(invoice).output("arraybuffer");
    const disposition =
      request.nextUrl.searchParams.get("inline") === "1" ? "inline" : "attachment";
    return new Response(pdf, {
      headers: {
        ...PRIVATE,
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${invoicePdfFileName(invoice)}"`,
      },
    });
  } catch (error) {
    console.error("Invoice PDF generation failed", error);
    return Response.json(
      { error: "The invoice PDF could not be generated. Please try again." },
      { status: 500, headers: PRIVATE },
    );
  }
}
