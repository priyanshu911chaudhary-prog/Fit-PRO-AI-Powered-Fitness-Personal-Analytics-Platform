import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { DashboardStats } from "../types";

export function DashboardMetrics({ metrics }: { metrics?: DashboardStats["metrics"] }) {
  const rows = [
    { label: "Body Mass Index", value: metrics?.bmi, note: metrics?.category || "Add a measurement" },
    { label: "Resting energy", value: metrics?.bmr, unit: "kcal/day", note: "At rest" },
    { label: "Daily energy", value: metrics?.tdee, unit: "kcal/day", note: "With activity" },
  ];

  return (
    <div className="journal-metrics">
      <h2>Body metrics</h2>
      <dl>
        {rows.map(({ label, value, unit, note }) => (
          <div key={label}>
            <dt>{label}<span>{note}</span></dt>
            <dd>{value == null ? "—" : value.toLocaleString()}{value != null && unit && <small>{unit}</small>}</dd>
          </div>
        ))}
      </dl>
      <Link href="/profile" className="journal-text-link">Edit profile <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </div>
  );
}
