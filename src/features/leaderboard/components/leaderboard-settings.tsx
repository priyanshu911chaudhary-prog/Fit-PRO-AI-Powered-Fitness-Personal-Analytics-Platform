"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { UserPreferencesData } from "@/features/leaderboard/hooks/use-leaderboard";
import type { UpdateLeaderboardPreferencesInput } from "@/validators/leaderboard.validator";

interface LeaderboardSettingsProps {
  preferences: UserPreferencesData;
  isSaving: boolean;
  onClose: () => void;
  onSave: (data: UpdateLeaderboardPreferencesInput) => Promise<boolean>;
}

export function LeaderboardSettings({ preferences, isSaving, onClose, onSave }: LeaderboardSettingsProps) {
  const goals = [
    { key: "weeklyWorkoutGoal", label: "Workouts per week", min: 1, max: 14, value: preferences.pendingWeeklyWorkoutGoal ?? preferences.weeklyWorkoutGoal },
    { key: "dailyProteinTarget", label: "Protein per day (g)", min: 30, max: 350, value: preferences.pendingDailyProteinTarget ?? preferences.dailyProteinTarget },
    { key: "dailyHydrationTarget", label: "Water per day (ml)", min: 1000, max: 6000, value: preferences.pendingDailyHydrationTarget ?? preferences.dailyHydrationTarget },
  ] as const;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const optIn = form.has("optIn");
    const displayName = String(form.get("displayName")).trim();
    const changes: UpdateLeaderboardPreferencesInput = {};
    if (optIn !== preferences.optIn) changes.optIn = optIn;
    if (displayName !== preferences.displayName) changes.displayName = displayName;
    for (const goal of goals) {
      const value = Number(form.get(goal.key));
      if (value !== goal.value) changes[goal.key] = value;
    }
    if (Object.keys(changes).length === 0 || await onSave(changes)) onClose();
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={isSaving} className="grid min-w-0 gap-4">
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <label className="flex w-fit items-center gap-2 text-sm font-medium">
            <input name="optIn" type="checkbox" defaultChecked={preferences.optIn} className="size-4 accent-primary" />
            Show my score in public rankings
          </label>
          <div className="grid gap-1.5">
            <Label htmlFor="display-name">Public display name</Label>
            <Input id="display-name" name="displayName" defaultValue={preferences.displayName} maxLength={30} required />
          </div>
        </div>

        <fieldset className="min-w-0 border-t border-border pt-2">
          <legend className="pe-2 text-sm font-semibold">Goals</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {goals.map(({ key, label, min, max, value }) => (
              <div key={key} className="grid gap-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input id={key} name={key} type="number" min={min} max={max} step="any" defaultValue={value} required />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {preferences.pendingGoalsEffectiveWeekStart
              ? `Scheduled goals start ${preferences.pendingGoalsEffectiveWeekStart} (IST).`
              : "During an active competition week, goal changes take effect the following Monday (IST)."}
          </p>
        </fieldset>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm">{isSaving ? "Saving…" : "Save settings"}</Button>
        </div>
      </fieldset>
    </form>
  );
}
