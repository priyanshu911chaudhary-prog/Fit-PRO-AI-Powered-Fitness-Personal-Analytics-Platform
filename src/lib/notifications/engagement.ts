import type { INotificationPreferences } from "@/models/notificationPreferences";
import type { NotificationCategory } from "@/models/notification";
import { WaterLog } from "@/models/waterLog";
import { MealLog } from "@/models/mealLog";
import { WorkoutLog } from "@/models/workoutLog";
import { WorkoutPlan } from "@/models/workoutPlan";
import { Notification } from "@/models/notification";
import { resolveUserTargets } from "@/lib/leaderboard/targets";
import { isQualifyingWorkout } from "@/lib/leaderboard/scoring";
import { formatInTimezone, getDayBoundsInTimezone } from "@/lib/timezone";
import { readJournal } from "@/lib/weekly-journal";
import { getReviewDates, summarizeWeeklyProgress } from "@/lib/weekly-progress";
import { evaluateDailyCheckIn, formatLocalTime, getLocalWeekday, type ProposedNotification } from "./rules";

export async function dailyPrompt(userId: string, preferences: INotificationPreferences, now: Date, only?: NotificationCategory) {
  const timezone = preferences.timezone;
  const localDate = formatInTimezone(now, timezone);
  const currentTime = formatLocalTime(now, timezone);
  const targets = await resolveUserTargets(userId);
  const { startOfDay, endOfDay } = getDayBoundsInTimezone(timezone, localDate);

  // Fetch activity for localDate
  const [waterLogs, mealLogs, workoutLogs, activePlan] = await Promise.all([
    WaterLog.find({
      user: userId,
      date: { $gte: startOfDay, $lte: endOfDay },
    }).select("amountMl date"),
    MealLog.find({
      user: userId,
      consumedDate: localDate,
    }).select("totalProtein"),
    WorkoutLog.find({
      user: userId,
      date: localDate,
    }),
    WorkoutPlan.findOne({
      user: userId,
      isActive: true,
    }),
  ]);

  const loggedWaterMl = waterLogs
    .filter((w) => formatInTimezone(w.date, timezone) === localDate)
    .reduce((sum, w) => sum + (Number(w.amountMl) || 0), 0);

  const loggedProteinGrams = mealLogs.reduce(
    (sum, m) => sum + (Number(m.totalProtein) || 0),
    0
  );
  const mealCount = mealLogs.length;

  const hasQualifyingWorkoutToday = workoutLogs.some((w) => isQualifyingWorkout(w));

  // Check scheduled workout in active plan for today's weekday
  const currentWeekday = getLocalWeekday(now, timezone);
  let hasWorkoutScheduledToday = false;
  if (activePlan && Array.isArray(activePlan.schedule)) {
    const scheduledDay = activePlan.schedule.find(
      (s) => s.day?.toLowerCase() === currentWeekday
    );
    if (scheduledDay && Array.isArray(scheduledDay.exercises) && scheduledDay.exercises.length > 0) {
      hasWorkoutScheduledToday = true;
    }
  }

  const recent = only ? [] : await Notification.find({
    user: userId, type: { $in: ["hydration_nudge", "nutrition_nudge", "workout_nudge"] },
    createdAt: { $gte: new Date(now.getTime() - 7 * 86400000) },
  }).sort({ createdAt: -1 }).select("category dismissedAt").limit(7).lean();

  return evaluateDailyCheckIn({
    recentCategories: recent.map(row => row.category),
    dismissedCategories: recent.filter(row => row.dismissedAt).map(row => row.category),
    userId,
    localDate,
    currentTime,
    timezone,
    preferences: {
      proactiveNudgesEnabled: preferences.proactiveNudgesEnabled,
      categories: {
        hydration: preferences.categories.hydration && (!only || only === "hydration"),
        workout: preferences.categories.workout && (!only || only === "workout"),
        nutrition: preferences.categories.nutrition && (!only || only === "nutrition"),
      },
      quietHours: preferences.quietHours,
    },
    targets,
    activity: {
      loggedWaterMl,
      loggedProteinGrams,
      mealCount,
      hasQualifyingWorkoutToday,
      hasWorkoutScheduledToday,
    },
    todayNotificationCounts: {
      proactiveCheckIns: 0,
      externalDeliveries: 0,
    },
  });
}

export async function weeklyPrompt(userId: string, preferences: INotificationPreferences, localDate: string): Promise<ProposedNotification | null> {
  const dates = getReviewDates(localDate, "previous");
  const [journal, targets] = await Promise.all([
    readJournal(userId, preferences.timezone, dates),
    resolveUserTargets(userId),
  ]);
  const { workout, hydration, nutrition } = preferences.categories;
  const visible = journal.map(day => ({
    date: day.date,
    workouts: workout ? day.workouts : 0,
    meals: nutrition ? day.meals : 0,
    proteinG: nutrition ? day.proteinG : 0,
    waterMl: hydration ? day.waterMl : 0,
    waterEntries: hydration ? day.waterEntries : 0,
  }));
  const week = summarizeWeeklyProgress(visible, targets);
  if (!week.trackedDays) return null;

  const highlights = [
    workout && `Workouts logged: ${week.workouts}.`,
    hydration && `Water logged: ${Math.round(week.waterMl)} ml. Daily goal reached on ${week.hydrationDaysAtTarget} of 7 days.`,
    nutrition && `Meals logged: ${week.meals}. Protein goal reached on ${week.proteinDaysAtTarget} of 7 days.`,
  ].filter(Boolean);
  const tip = workout && hydration && nutrition ? week.suggestion : "Choose one habit to keep tracking this week.";
  return {
    type: "weekly_digest", category: "general", title: "Your week in Fit-PRO",
    body: [`${dates[0]} to ${dates[6]} · ${week.trackedDays} of 7 days logged`, ...highlights, tip].join("\n"),
    destinationUrl: "/dashboard",
    dedupeKey: `${userId}:weekly_digest:${dates[0]}`,
    metadata: { localDate, categoryMask: categoryMask(preferences) },
  };
}

export function categoryMask({ categories }: INotificationPreferences) {
  return [categories.hydration, categories.workout, categories.nutrition].map(Number).join("");
}

export function deliveryChannels(prefs: INotificationPreferences, digest: boolean) {
  const enabled: ("email" | "push")[] = [];
  if (!digest && prefs.channels.push) enabled.push("push");
  if (prefs.channels.email) enabled.push("email");
  if (enabled.length === 2 && prefs.preferredChannel && prefs.preferredChannel !== "all") {
    return [prefs.preferredChannel];
  }
  return enabled;
}
