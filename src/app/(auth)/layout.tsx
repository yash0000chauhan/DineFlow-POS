import { ChefHat, ReceiptText, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Logo } from "@/components/shared/logo";

const HIGHLIGHTS = [
  {
    icon: ChefHat,
    title: "Floor to kitchen",
    body: "Orders sent from the POS appear on the kitchen display within seconds.",
  },
  {
    icon: ReceiptText,
    title: "Accurate billing",
    body: "Server-computed totals with discounts, tax, split payments and sequential invoices.",
  },
  {
    icon: ShieldCheck,
    title: "Role-based access",
    body: "Owners, managers, cashiers, waiters and kitchen staff see only what they need.",
  },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="bg-primary text-primary-foreground relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between">
        <div
          className="bg-primary-foreground/10 pointer-events-none absolute -top-32 -right-32 size-96 rounded-full"
          aria-hidden
        />
        <div
          className="bg-primary-foreground/5 pointer-events-none absolute -bottom-40 -left-24 size-[28rem] rounded-full"
          aria-hidden
        />
        <Logo inverted className="relative" />
        <div className="relative max-w-md space-y-8">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance">
            Run every table, ticket and bill from one place.
          </h2>
          <ul className="space-y-5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="bg-primary-foreground/15 flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <item.icon className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="block font-medium">{item.title}</span>
                  <span className="text-primary-foreground/80 block text-sm">{item.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-primary-foreground/70 relative text-sm">
          Built for restaurants, cafés and cloud kitchens.
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm space-y-8">
          <Logo className="lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  );
}
