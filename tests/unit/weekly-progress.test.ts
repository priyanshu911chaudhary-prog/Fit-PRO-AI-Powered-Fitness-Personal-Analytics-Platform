import { describe, expect, it } from "vitest";
import { getReviewDates, summarizeWeeklyProgress, type ReviewDay } from "@/lib/weekly-progress";

const targets = { weeklyWorkoutGoal: 3, dailyProteinTarget: 100, dailyHydrationTarget: 2000 };
const monday: ReviewDay = { date: "2026-12-28", workouts: 0, meals: 1, proteinG: 170, waterEntries: 1, waterMl: 3500 };
const tuesday: ReviewDay = { date: "2026-12-29", workouts: 1, meals: 1, proteinG: 30, waterEntries: 1, waterMl: 500 };

describe("Weekly progress review", () => {
  it("uses a Monday start and includes only elapsed dates for the current week", () => {
    expect(getReviewDates("2027-01-01", "current")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    ]);
    expect(getReviewDates("2027-01-04", "previous")).toHaveLength(7);
    expect(getReviewDates("2027-01-04", "current")).toEqual(["2027-01-04"]);
  });

  it("compares running totals and keeps daily target adherence separate", () => {
    expect(summarizeWeeklyProgress([monday, tuesday], targets)).toMatchObject({
      workouts: 1, meals: 2, trackedDays: 2,
      proteinG: 200, proteinTargetToDate: 200, proteinDaysAtTarget: 1,
      waterMl: 4000, hydrationTargetToDate: 4000, hydrationDaysAtTarget: 1,
      suggestion: "Put your next workout on your calendar and log it when you finish.",
    });
  });

  it("gives a first logging step when there are no entries", () => {
    const emptyDay = { ...monday, meals: 0, proteinG: 0, waterEntries: 0, waterMl: 0 };
    expect(summarizeWeeklyProgress([emptyDay], targets)).toMatchObject({
      trackedDays: 0, suggestion: "Record your next meal to start building a picture of your week.",
    });
  });
});
