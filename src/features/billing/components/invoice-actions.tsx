"use client";

import { Download, Printer } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export function InvoiceActions({
  invoiceId,
  invoiceNumber,
  autoPrint = false,
}: {
  invoiceId: string;
  invoiceNumber: string;
  autoPrint?: boolean;
}) {
  useEffect(() => {
    if (!autoPrint) return;
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button asChild className="h-11">
        <a
          href={`/api/invoices/${invoiceId}/pdf`}
          download={`${invoiceNumber}.pdf`}
          aria-label="Download PDF"
        >
          <Download className="size-4" aria-hidden />
          Download PDF
        </a>
      </Button>
      <Button variant="outline" className="h-11" onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden />
        Print receipt
      </Button>
    </div>
  );
}
