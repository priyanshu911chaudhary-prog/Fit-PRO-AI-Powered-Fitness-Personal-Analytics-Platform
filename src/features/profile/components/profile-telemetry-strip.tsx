import { JournalTotals } from "@/components/journal-totals";
import type { ProfileMetrics } from "../types";

export function ProfileTelemetryStrip({ metrics }: { metrics: ProfileMetrics | null }) {
  return (
    <div className="profile-summary">
      <JournalTotals label="Body metrics" totals={[
        { label: "Body mass index", value: metrics?.bmi ?? "—", unit: metrics?.bmiCategory },
        { label: "Resting energy", value: metrics?.bmr?.toLocaleString() ?? "—", unit: metrics ? "kcal/day" : undefined },
        { label: "Daily energy", value: metrics?.tdee?.toLocaleString() ?? "—", unit: metrics ? "kcal/day" : undefined },
      ]} />
    </div>
  );
}
