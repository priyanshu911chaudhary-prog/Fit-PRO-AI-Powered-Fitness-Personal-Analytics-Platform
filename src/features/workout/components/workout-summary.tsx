import { JournalTotals } from "@/components/journal-totals";

interface WorkoutSummaryProps {
  totalVolumeTonnage: number;
  exercisesCount: number;
  totalSetsCount: number;
  estimatedCaloriesBurn: number;
}

export function WorkoutSummary({ totalVolumeTonnage, exercisesCount, totalSetsCount, estimatedCaloriesBurn }: WorkoutSummaryProps) {
  return <JournalTotals label="Workout totals" totals={[
    { id: "hud-volume-tonnage", label: "Total load", value: totalVolumeTonnage.toLocaleString(), unit: "kg" },
    { id: "hud-planned-exercises", label: "Exercises", value: exercisesCount },
    { id: "hud-total-sets", label: "Sets", value: totalSetsCount },
    { id: "hud-estimated-burn", label: "Estimated burn", value: estimatedCaloriesBurn, unit: "kcal" },
  ]} />;
}
