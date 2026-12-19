import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateQuery } from "@/lib/api/with-validation";
import { resolveUserTargets } from "@/lib/leaderboard/targets";
import { formatInTimezone, getDayBoundsInTimezone, getUserTimezone } from "@/lib/timezone";
import { getReviewDates, summarizeWeeklyProgress, type ReviewDay } from "@/lib/weekly-progress";
import { MealLog } from "@/models/mealLog";
import { WaterLog } from "@/models/waterLog";
import { WorkoutLog } from "@/models/workoutLog";

const querySchema = z.object({ week: z.enum(["current", "previous"]).default("current") });

export const GET = withHandler(withAuth(async (req: NextRequest, _ctx, { userId }) => {
  const { week } = await validateQuery(req, querySchema);
  const timezone = getUserTimezone(req);
  const dates = getReviewDates(formatInTimezone(new Date(), timezone), week);
  const window = {
    $gte: getDayBoundsInTimezone(timezone, dates[0]).startOfDay,
    $lte: getDayBoundsInTimezone(timezone, dates[dates.length - 1]).endOfDay,
  };

  const [workouts, meals, water, targets] = await Promise.all([
    WorkoutLog.find({ user: userId, $or: [
      { date: { $in: dates } },
      { date: { $in: [null, ""] }, createdAt: window },
    ] }).select("date createdAt").lean(),
    MealLog.find({ user: userId, $or: [
      { consumedDate: { $in: dates } },
      { consumedDate: { $in: [null, ""] }, createdAt: window },
    ] }).select("consumedDate createdAt totalProtein").lean(),
    WaterLog.find({ user: userId, $or: [
      { date: window },
      { date: null, createdAt: window },
    ] }).select("date createdAt amountMl amount").lean(),
    resolveUserTargets(userId),
  ]);

  const days = new Map<string, ReviewDay>(dates.map((date) => [date, {
    date, workouts: 0, meals: 0, proteinG: 0, waterEntries: 0, waterMl: 0,
  }]));
  for (const workout of workouts) {
    const day = days.get(workout.date || formatInTimezone(workout.createdAt, timezone));
    if (day) day.workouts++;
  }
  for (const meal of meals) {
    const day = days.get(meal.consumedDate || formatInTimezone(meal.createdAt, timezone));
    if (day) {
      day.meals++;
      day.proteinG += meal.totalProtein || 0;
    }
  }
  for (const log of water) {
    const day = days.get(formatInTimezone(log.date ?? log.createdAt, timezone));
    if (day) {
      day.waterEntries++;
      day.waterMl += Number(log.amountMl ?? (log as { amount?: number }).amount ?? 0);
    }
  }

  return NextResponse.json(new ApiResponse(200, "Weekly progress review fetched", summarizeWeeklyProgress([...days.values()], targets)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}));
