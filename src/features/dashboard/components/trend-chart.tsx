"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatMoney, formatMoneyCompact } from "@/lib/money";

import { formatBucket } from "../format";

type Point = { bucket: string; revenue: number | null; orders: number };

export function TrendChart({
  points,
  unit,
  metric,
  currency,
}: {
  points: Point[];
  unit: "hour" | "day";
  metric: "revenue" | "orders";
  currency: string;
}) {
  const data = points.map((p) => ({
    label: formatBucket(p.bucket, unit),
    value: metric === "revenue" ? (p.revenue ?? 0) : p.orders,
  }));
  const format = (v: number) => (metric === "revenue" ? formatMoney(v, currency) : `${v} orders`);

  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={`${metric === "revenue" ? "Revenue" : "Orders"} trend chart`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            minTickGap={16}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={metric === "revenue" ? 64 : 32}
            allowDecimals={false}
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            tickFormatter={(v: number) =>
              metric === "revenue" ? formatMoneyCompact(v, currency) : String(v)
            }
          />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            contentStyle={{
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--popover)",
              fontSize: 12,
            }}
            formatter={(value) => [
              format(Number(value)),
              metric === "revenue" ? "Revenue" : "Orders",
            ]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#trendFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
