import { formatInTimezone, getDayBoundsInTimezone } from "./timezone";
import { MealLog } from "@/models/mealLog";
import { WaterLog } from "@/models/waterLog";
import { WorkoutLog } from "@/models/workoutLog";
import type { JournalDay } from "./weekly-coach";

export async function readJournal(userId: string, timezone: string, dates: string[], detail = false) {
  const window = {
    $gte: getDayBoundsInTimezone(timezone, dates[0]).startOfDay,
    $lte: getDayBoundsInTimezone(timezone, dates[dates.length - 1]).endOfDay,
  };

  const [workouts, meals, water] = await Promise.all([
    WorkoutLog.find({ user: userId, $or: [
      { date: { $in: dates } },
      { date: { $in: [null, ""] }, createdAt: window },
    ] }).select(detail ? "date createdAt completionPercentage exercises.exerciseId" : "date createdAt").lean(),
    MealLog.find({ user: userId, $or: [
      { consumedDate: { $in: dates } },
      { consumedDate: { $in: [null, ""] }, createdAt: window },
    ] }).select("consumedDate createdAt totalProtein").lean(),
    WaterLog.find({ user: userId, $or: [
      { date: window },
      { date: null, createdAt: window },
    ] }).select("date createdAt amountMl amount").lean(),
  ]);

  const days = new Map<string, JournalDay>(dates.map((date) => [date, {
    date, sessions: [], workouts: 0, meals: 0, proteinG: 0, waterEntries: 0, waterMl: 0,
  }]));
  for (const workout of workouts) {
    const day = days.get(workout.date || formatInTimezone(workout.createdAt, timezone));
    if (!day) continue;
    day.workouts++;
    if (detail && workout.completionPercentage === 100) {
      day.sessions.push((workout.exercises ?? []).map(item => String(item.exerciseId)));
    }
  }
  for (const meal of meals) {
    const day = days.get(meal.consumedDate || formatInTimezone(meal.createdAt, timezone));
    if (day) {
      day.meals++;
      day.proteinG += meal.totalProtein || 0;
    }
  }
  // Reuse a single calendar formatter across all hydration entries in the window.
  const calendar = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year:"numeric", month:"2-digit", day:"2-digit",
  });
  for (const log of water) {
    const day = days.get(calendar.format(log.date ?? log.createdAt));
    if (day) {
      day.waterEntries++;
      day.waterMl += Number(log.amountMl ?? (log as { amount?: number }).amount ?? 0);
    }
  }

  return [...days.values()];
}

export async function readHistory(user: string, zone: string, dates: string[]) {
  return readJournal(user, zone, dates, true);
}
