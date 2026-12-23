"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { formatMoney } from "@/lib/money";

import { PAYMENT_METHOD_LABEL, percent } from "../format";
import type { PaymentMethod } from "../schemas";

const COLORS: Record<PaymentMethod, string> = {
  upi: "var(--chart-1)",
  card: "var(--chart-3)",
  cash: "var(--chart-2)",
  other: "var(--chart-5)",
};

export function PaymentChart({
  methods,
  currency,
}: {
  methods: { method: PaymentMethod; amount: number; count: number }[];
  currency: string;
}) {
  const total = methods.reduce((sum, m) => sum + m.amount, 0);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col">
      <div className="h-40 w-40 shrink-0" role="img" aria-label="Payment method distribution chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={methods}
              dataKey="amount"
              nameKey="method"
              innerRadius={44}
              outerRadius={72}
              paddingAngle={2}
              strokeWidth={0}
              isAnimationActive={false}
            >
              {methods.map((m) => (
                <Cell key={m.method} fill={COLORS[m.method]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }}
              formatter={(value, name) => [
                formatMoney(Number(value), currency),
                PAYMENT_METHOD_LABEL[name as PaymentMethod],
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-3" data-testid="payment-methods">
        {methods.map((m) => (
          <li key={m.method} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <span
                className="size-2.5 rounded-full"
                style={{ background: COLORS[m.method] }}
                aria-hidden
              />
              <span className="font-medium">{PAYMENT_METHOD_LABEL[m.method]}</span>
              <span className="text-muted-foreground">{percent(m.amount, total)}%</span>
            </span>
            <span className="text-right tabular-nums">
              {formatMoney(m.amount, currency)}
              <span className="text-muted-foreground block text-xs">
                {m.count} {m.count === 1 ? "payment" : "payments"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
