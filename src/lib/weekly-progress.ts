import { shiftCalendarDay } from "./nutrition-engine";
import type { LeaderboardTargets } from "./leaderboard/types";

export type ReviewWeek = "current" | "previous";

export interface ReviewDay {
  date: string;
  workouts: number;
  meals: number;
  proteinG: number;
  waterEntries: number;
  waterMl: number;
}

export function getReviewDates(today: string, week: ReviewWeek) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const elapsedDays = (weekday + 6) % 7;
  const start = shiftCalendarDay(today, -elapsedDays - (week === "previous" ? 7 : 0));
  return Array.from({ length: week === "previous" ? 7 : elapsedDays + 1 }, (_, index) => shiftCalendarDay(start, index));
}

export function summarizeWeeklyProgress(days: ReviewDay[], targets: LeaderboardTargets) {
  const totals = days.reduce((total, day) => ({
    workouts: total.workouts + day.workouts,
    meals: total.meals + day.meals,
    proteinG: total.proteinG + day.proteinG,
    waterEntries: total.waterEntries + day.waterEntries,
    waterMl: total.waterMl + day.waterMl,
    trackedDays: total.trackedDays + Number(day.workouts + day.meals + day.waterEntries > 0),
  }), { workouts: 0, meals: 0, proteinG: 0, waterEntries: 0, waterMl: 0, trackedDays: 0 });

  const proteinDaysAtTarget = days.filter((day) => day.proteinG >= targets.dailyProteinTarget).length;
  const hydrationDaysAtTarget = days.filter((day) => day.waterMl >= targets.dailyHydrationTarget).length;
  const actions = [
    {
      coverage: hydrationDaysAtTarget / days.length,
      suggestion: "Set a reminder to log the water you drink with lunch tomorrow.",
    },
    {
      coverage: proteinDaysAtTarget / days.length,
      suggestion: "Log your next meal as you eat it so its protein counts toward your daily target.",
    },
    {
      coverage: totals.workouts / targets.weeklyWorkoutGoal,
      suggestion: "Put your next workout on your calendar and log it when you finish.",
    },
  ];
  const weakest = actions.reduce((lowest, action) => action.coverage < lowest.coverage ? action : lowest);
  const suggestion = totals.trackedDays === 0
    ? "Record your next meal to start building a picture of your week."
    : weakest.coverage < 1
      ? weakest.suggestion
      : "Pick one logging habit that worked this week and schedule a reminder to repeat it next week.";

  return {
    ...totals,
    targets,
    proteinTargetToDate: targets.dailyProteinTarget * days.length,
    hydrationTargetToDate: targets.dailyHydrationTarget * days.length,
    proteinDaysAtTarget,
    hydrationDaysAtTarget,
    days,
    suggestion,
  };
}

export type WeeklyProgressReview = ReturnType<typeof summarizeWeeklyProgress>;
