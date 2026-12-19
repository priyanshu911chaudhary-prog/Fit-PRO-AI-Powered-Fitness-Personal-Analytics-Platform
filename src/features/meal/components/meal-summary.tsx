import { JournalTotals } from "@/components/journal-totals";
import type { MacroBreakdown, DailyNutritionTarget } from "../types";

interface MealSummaryProps {
  macros: MacroBreakdown;
  targets?: DailyNutritionTarget;
}

export function MealSummary({ macros, targets }: MealSummaryProps) {
  return <JournalTotals label="Daily nutrition totals" totals={[
    { label: "Energy", value: macros.totalCalories, unit: "kcal", target: targets?.targetCalories },
    { label: "Protein", value: macros.totalProtein, unit: "g", target: targets?.targetProtein },
    { label: "Carbs", value: macros.totalCarbs, unit: "g", target: targets?.targetCarbs },
    { label: "Fat", value: macros.totalFat, unit: "g", target: targets?.targetFat },
  ]} />;
}
