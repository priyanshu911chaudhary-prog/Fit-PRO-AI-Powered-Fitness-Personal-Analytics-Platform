"use client";

import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import type { ChartMetric, DashboardStats } from "../types";
import { formatSafeDate } from "../lib/dashboard-helpers";

export default function MeasurementChart({
  filteredChartData,
  chartMetric,
}: {
  filteredChartData: DashboardStats["weightHistory"];
  chartMetric: ChartMetric;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={filteredChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="telemetryGrad" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="5%"
              stopColor={chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)"}
              stopOpacity={0.3}
            />
            <stop
              offset="95%"
              stopColor={chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)"}
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" opacity={0.08} vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={formatSafeDate}
          tick={{ fontSize: 11, fill: "currentColor", opacity: 0.55 }}
          tickLine={false}
          axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
        />
        <YAxis
          domain={
            chartMetric === "weight"
              ? ["dataMin - 1", "dataMax + 1"]
              : ["dataMin - 0.5", "dataMax + 0.5"]
          }
          tick={{ fontSize: 11, fill: "currentColor", opacity: 0.55 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          content={({ active, payload, label }) => {
            if (active && payload && payload.length) {
              return (
                <div className="rounded-xl border border-border/80 bg-card p-3 shadow-sm ">
                  <p className="text-xs font-mono text-muted-foreground">
                    {formatSafeDate(String(label))}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)",
                      }}
                    />
                    <span className="text-sm font-bold font-mono text-foreground">
                      {payload[0].value} {chartMetric === "weight" ? "kg" : "BMI"}
                    </span>
                  </div>
                </div>
              );
            }
            return null;
          }}
        />
        <Area
          type="monotone"
          dataKey={chartMetric}
          name={chartMetric === "weight" ? "Weight (kg)" : "BMI"}
          stroke={chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)"}
          strokeWidth={2.5}
          dot={{
            r: 3.5,
            fill: chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)",
            strokeWidth: 2,
            stroke: "#0B0F0E",
          }}
          activeDot={{
            r: 6,
            fill: chartMetric === "weight" ? "var(--chart-1)" : "var(--chart-3)",
            stroke: "#fff",
            strokeWidth: 2,
          }}
          fillOpacity={1}
          fill="url(#telemetryGrad)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
