"use client";

import { Button } from "@/components/ui/button";
import type { LeaderboardApiResponse } from "@/lib/leaderboard/types";

interface LeaderboardUserCardProps {
  currentUser?: LeaderboardApiResponse["currentUser"];
  onOpenSettings: React.MouseEventHandler<HTMLButtonElement>;
}

export function LeaderboardUserCard({ currentUser, onOpenSettings }: LeaderboardUserCardProps) {
  if (!currentUser) return null;

  const { rank, displayScore, isEligible, ineligibilityReason, optIn, displayName, breakdown } = currentUser;
  const metrics = [
    { label: "Workouts", points: breakdown.workoutComponentScore, max: 40, detail: `${breakdown.qualifyingWorkoutsCount} / ${breakdown.weeklyWorkoutGoal} qualifying workouts` },
    { label: "Protein", points: breakdown.proteinComponentScore, max: 30, detail: `${breakdown.dailyProteinTarget} g daily goal` },
    { label: "Hydration", points: breakdown.hydrationComponentScore, max: 30, detail: `${breakdown.dailyHydrationTarget.toLocaleString()} ml daily goal` },
  ];

  return (
    <section aria-labelledby="leaderboard-score-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="leaderboard-score-heading" className="text-base font-bold">Your Fit Score</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {displayName} · {optIn ? rank === null ? "Unranked" : `Rank #${rank}` : "Private"} · {breakdown.trackedDaysCount} days logged
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-3xl font-bold tabular-nums leading-none text-primary">
            {displayScore.toFixed(2)} <span className="text-sm font-medium text-muted-foreground">/ 100</span>
          </p>
          {!optIn && <Button size="sm" onClick={onOpenSettings}>Join rankings</Button>}
        </div>
      </div>
      {optIn && !isEligible && (
        <p className="mt-3 text-sm text-muted-foreground">{ineligibilityReason || "Log activity on 4 days to qualify."}</p>
      )}
      <dl className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-3 sm:gap-5">
        {metrics.map(({ label, points, max, detail }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-2 gap-y-1.5 text-sm">
            <dt className="font-semibold">{label}</dt>
            <dd className="text-right text-xs tabular-nums text-muted-foreground">{points.toFixed(1)} / {max}</dd>
            <dd className="col-span-2"><progress aria-label={`${label} score`} value={points} max={max} /></dd>
            <dd className="col-span-2 text-xs text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
