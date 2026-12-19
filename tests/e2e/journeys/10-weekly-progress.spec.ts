import { expect, test } from "@playwright/test";
import { getReviewDates } from "@/lib/weekly-progress";
import { formatInTimezone, getDayBoundsInTimezone } from "@/lib/timezone";
import { LeaderboardSettings } from "@/models/leaderboardSettings";
import { MealLog } from "@/models/mealLog";
import { WaterLog } from "@/models/waterLog";
import { WorkoutLog } from "@/models/workoutLog";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { E2ETestContext } from "../fixtures/test-context";

const timezone = "Asia/Kolkata";
test.use({ timezoneId: timezone });

test("compares the signed-in user's weekly logs with targets and opens each dated journal", async ({ page, context, baseURL }) => {
  const ctx = new E2ETestContext();
  const { user, accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });
  const other = await ctx.createTestUser();
  const date = getReviewDates(formatInTimezone(new Date(), timezone), "previous")[0];
  const { startOfDay } = getDayBoundsInTimezone(timezone, date);

  try {
    await LeaderboardSettings.create({ user: user._id, weeklyWorkoutGoal: 4, dailyProteinTarget: 100, dailyHydrationTarget: 2000 });
    const [meal, ownWorkout, otherWorkout, ownWater, otherWater] = await Promise.all([
      MealLog.create({ user: user._id, title: "Weekly review test lunch", mealType: "lunch", consumedDate: date,
        meals: [], totalCalories: 420, totalProtein: 45, totalCarbs: 40, totalFat: 10 }),
      WorkoutLog.create({ user: user._id, title: "Weekly review test workout", date, totalDuration: 30, exercises: [] }),
      WorkoutLog.create({ user: other.user._id, title: "Another user's workout", date, totalDuration: 60, exercises: [] }),
      WaterLog.create({ user: user._id, amountMl: 2222, date: startOfDay }),
      WaterLog.create({ user: other.user._id, amountMl: 1234, date: startOfDay }),
    ]);
    ctx.createdMealLogIds.push(meal._id);
    ctx.createdWorkoutLogIds.push(ownWorkout._id, otherWorkout._id);
    ctx.createdWaterLogIds.push(ownWater._id, otherWater._id);
    await setAuthCookies(context, baseURL!, accessToken, refreshToken);

    const review = page.getByRole("region", { name: "Weekly progress review" });
    const openLastWeek = async () => {
      await page.goto("/dashboard");
      await review.getByRole("button", { name: "Last week" }).click();
      await expect(review.getByText("1 of 7 days logged", { exact: false })).toBeVisible();
    };

    await openLastWeek();
    await expect(review.getByText("1 / 4", { exact: true })).toBeVisible();
    await expect(review.getByText("45 / 700 g", { exact: true })).toBeVisible();
    await expect(review.getByText("2,222 / 14,000 ml", { exact: true })).toBeVisible();
    await expect(review.getByText("One thing to try", { exact: true })).toHaveCount(1);

    await review.getByRole("link", { name: "1 meal", exact: true }).click();
    await expect(page.getByText(`Logged Meals for ${date}`, { exact: true })).toBeVisible();
    await expect(page.getByText("Weekly review test lunch", { exact: true })).toBeVisible();

    await openLastWeek();
    await review.getByRole("link", { name: "1 workout", exact: true }).click();
    await expect(page.getByText(`Logged Workouts for ${date}`, { exact: true })).toBeVisible();
    await expect(page.getByText("Weekly review test workout", { exact: true })).toBeVisible();

    await openLastWeek();
    await review.getByRole("link", { name: "1 water entry", exact: true }).click();
    await expect(page.getByText(`Water logs for ${date}`, { exact: true })).toBeVisible();
    await expect(page.getByText("+2222 ml", { exact: true })).toBeVisible();
    await expect(page.getByText("+1234 ml", { exact: true })).toHaveCount(0);
  } finally {
    await ctx.cleanup();
  }
});
