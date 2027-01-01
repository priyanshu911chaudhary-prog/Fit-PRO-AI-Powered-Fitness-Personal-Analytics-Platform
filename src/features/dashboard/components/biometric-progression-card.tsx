"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Scale, Plus } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import dynamic from "next/dynamic";
import { ChartMetric, DashboardStats, MetricDelta, TimeRange } from "../types";
import { formatSafeDate } from "../lib/dashboard-helpers";
import { cn } from "cn";

const MeasurementChart = dynamic(() => import("./measurement-chart"), {
  loading: () => <p role="status">Loading chart…</p>,
});

function ChartViewport({ children }: React.PropsWithChildren) {
  const [visible, setVisible] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const target = ref.current;
    if (!target) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="h-68 w-full">
      {visible && children}
    </div>
  );
}

class ChartBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">Chart unavailable. View your measurements in the table below.</p>
    ) : (
      this.props.children
    );
  }
}

interface BiometricProgressionCardProps {
  filteredChartData: DashboardStats["weightHistory"];
  chartMetric: ChartMetric;
  onChartMetricChange: (metric: ChartMetric) => void;
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  metricDelta: MetricDelta | null;
}

export function BiometricProgressionCard({
  filteredChartData,
  chartMetric,
  onChartMetricChange,
  timeRange,
  onTimeRangeChange,
  metricDelta,
}: BiometricProgressionCardProps) {
  return (
    <Card className="gap-0">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold tracking-tight">Measurement history</h2>
            {metricDelta && (
              <Badge
                variant="outline"
                className={cn(
                  "text-xs font-mono px-2 py-0.5",
                  metricDelta.isPositive
                    ? "border-amber-500/30 text-amber-700 dark:text-amber-400 bg-amber-500/10"
                    : metricDelta.isZero
                      ? "border-muted-foreground/30 text-muted-foreground"
                      : "border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10",
                )}
              >
                {metricDelta.isPositive ? `+${metricDelta.diff}` : metricDelta.diff} {metricDelta.unit}
              </Badge>
            )}
          </div>
          <Link
            href="/bmi"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            Add measurement <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          <div role="group" aria-label="Measurement" className="journal-segments">
            <button
              type="button"
              aria-pressed={chartMetric === "weight"}
              onClick={() => onChartMetricChange("weight")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                chartMetric === "weight"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Weight
            </button>
            <button
              type="button"
              aria-pressed={chartMetric === "bmi"}
              onClick={() => onChartMetricChange("bmi")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                chartMetric === "bmi"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              BMI
            </button>
          </div>

          <div role="group" aria-label="Date range" className="journal-segments">
            {(["7d", "30d", "all"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={timeRange === r}
                onClick={() => onTimeRangeChange(r)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                  timeRange === r
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r === "all" ? "All time" : r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {filteredChartData.length > 0 ? (
          <>
            <ChartViewport>
              <ChartBoundary>
                <MeasurementChart filteredChartData={filteredChartData} chartMetric={chartMetric} />
              </ChartBoundary>
            </ChartViewport>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer py-2 font-medium">View measurement data</summary>
              <div
                className="max-h-60 overflow-auto"
                tabIndex={0}
                role="region"
                aria-label="Measurement readings"
              >
                <table className="w-full text-left tabular-nums">
                  <caption className="sr-only">
                    {chartMetric === "weight" ? "Weight (kg)" : "BMI"}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">{chartMetric === "weight" ? "Weight (kg)" : "BMI"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredChartData.map((row, index) => (
                      <tr key={row.date + "-" + index}>
                        <th className="py-1 font-normal" scope="row">
                          {formatSafeDate(row.date)}
                        </th>
                        <td>{row[chartMetric]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <div className="flex h-68 flex-col items-center justify-center gap-3 text-center text-xs text-muted-foreground">
            <div className="size-12 rounded-2xl bg-muted/20 border border-border/70 flex items-center justify-center">
              <Scale className="size-6 text-muted-foreground/60" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-foreground">No biometric records in this cycle</p>
              <p className="text-xs text-muted-foreground">Log a measurement to start your chart.</p>
            </div>
            <Link
              href="/bmi"
              className={cn(
                buttonVariants({ size: "sm" }),
                "bg-primary text-primary-foreground font-semibold text-xs h-8 px-3 mt-1",
              )}
            >
              <Plus className="size-3.5 mr-1" />
              Record Baseline Entry
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
