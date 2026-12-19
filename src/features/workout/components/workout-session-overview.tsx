import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMMON_SPLITS } from "../lib/constants";

interface WorkoutSessionOverviewProps {
  date: string;
  onDateChange: (date: string) => void;
  workoutType: string;
  onWorkoutTypeChange: (type: string) => void;
  duration: number;
  onDurationChange: (duration: number) => void;
}

export function WorkoutSessionOverview({
  date, onDateChange, workoutType, onWorkoutTypeChange, duration, onDurationChange,
}: WorkoutSessionOverviewProps) {
  return (
    <div className="journal-catalog-fields journal-workout-fields">
      <div className="grid content-start gap-1.5">
        <Label htmlFor="date">Session date</Label>
        <Input id="date" type="date" value={date} onChange={(e) => onDateChange(e.target.value)} required />
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="workoutType">Workout focus</Label>
        <Input id="workoutType" value={workoutType} placeholder="e.g. Chest & Triceps"
          onChange={(e) => onWorkoutTypeChange(e.target.value)} required />
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="duration">Duration (min)</Label>
        <Input id="duration" type="number" min={5} max={360} value={duration}
          onChange={(e) => onDurationChange(Number(e.target.value))} required />
      </div>
      <details className="journal-session-presets text-sm">
        <summary className="w-fit cursor-pointer font-medium text-primary">Quick presets</summary>
        <div className="mt-2 grid gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Workout focus presets">
            {COMMON_SPLITS.map((split) => (
              <button key={split} type="button" aria-pressed={workoutType === split}
                className="journal-catalog-option" onClick={() => onWorkoutTypeChange(split)}>{split}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Duration presets">
            {[30, 45, 60, 75, 90].map((minutes) => (
              <button key={minutes} type="button" aria-pressed={duration === minutes}
                className="journal-catalog-option" onClick={() => onDurationChange(minutes)}>{minutes} min</button>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
