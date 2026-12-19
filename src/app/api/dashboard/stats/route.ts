import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { TokenPayload } from "@/lib/auth/jwt";
import { calculateAge, calculateBMI, getFitnessMetrics } from "@/lib/fitness-calc";
import { formatInTimezone, getUserTimezone } from "@/lib/timezone";
import { getCachedOrFetch, getDashboardVersion } from "@/lib/cache/redis-cache";
import { Bmi } from "@/models/bmi";
import { MealLog } from "@/models/mealLog";
import { Profile } from "@/models/profile";
import { getWaterToday } from "@/lib/water-today";
import { WorkoutLog } from "@/models/workoutLog";
import { UserGenderEnum } from "@/constants";

const DASHBOARD_CACHE_TTL = 30; // 30 seconds

async function computeDashboardStats(userId: string, timeZone: string) {
  const todayStr = formatInTimezone(new Date(), timeZone);
  const [profile, initialBmiHistory, allWorkoutLogs, recentWorkouts, recentMeals, waterToday] =
    await Promise.all([
      Profile.findOne({ user: userId }),
      Bmi.find({ user: userId }).sort({ date: -1, _id: -1 }).limit(30).select("bmi weight date createdAt -_id"),
      WorkoutLog.find({ user: userId }).select("date createdAt"),
      WorkoutLog.find({ user: userId }).sort({ createdAt: -1 }).limit(3),
      MealLog.find({ user: userId }).sort({ createdAt: -1 }).limit(3),
      getWaterToday(userId, timeZone),
    ]);

  if (!profile) {
    throw new ApiError(404, "Profile not found. Please complete onboarding.");
  }

  let bmiHistory = initialBmiHistory.reverse();

  // Auto-seed initial baseline BMI record if none exists yet
  if (bmiHistory.length === 0 && profile.weight && profile.height) {
    const { bmi, category } = calculateBMI(profile.weight, profile.height);
    const baseline = await Bmi.create({
      user: userId,
      weight: profile.weight,
      height: profile.height,
      bmi,
      category,
      date: profile.createdAt || new Date(),
    });
    bmiHistory = [baseline];
  }

  const workoutDates = new Set(allWorkoutLogs.map((log) => {
    const selectedDate = typeof log.date === "string" ? log.date.trim() : "";
    return selectedDate || formatInTimezone(log.createdAt, timeZone);
  }));
  const day = new Date(`${todayStr}T00:00:00Z`);
  if (!workoutDates.has(todayStr)) day.setUTCDate(day.getUTCDate() - 1);
  let streak = 0;
  while (workoutDates.has(day.toISOString().slice(0, 10))) {
    streak++;
    day.setUTCDate(day.getUTCDate() - 1);
  }

  const { totalMl: totalWaterMl, targetAmount: targetWaterMl } = waterToday;

  const effectiveAge = profile.dob ? calculateAge(profile.dob) : profile.age || 25;
  const metrics = getFitnessMetrics({
    weight: profile.weight,
    height: profile.height,
    dob: profile.dob,
    age: effectiveAge,
    gender: profile.gender,
    activityLevel: profile.activityLevel,
  });

  const stats = {
    profileGender: profile.gender ?? UserGenderEnum.OTHER,
    streak,
    waterToday: {
      totalMl: totalWaterMl,
      targetMl: targetWaterMl,
      percentage: Math.min(100, Math.round((totalWaterMl / targetWaterMl) * 100)),
    },
    metrics: {
      bmi: metrics.bmi,
      category: metrics.bmiCategory,
      bmr: metrics.bmr,
      tdee: metrics.tdee,
      weight: profile.weight,
      height: profile.height,
    },
    weightHistory: bmiHistory.map((entry) => {
      const entryDate = entry.date || (entry as unknown as { createdAt?: Date }).createdAt || new Date();
      return {
        date: formatInTimezone(new Date(entryDate), timeZone),
        weight: entry.weight,
        bmi: entry.bmi,
      };
    }),
    recentWorkouts: recentWorkouts.map((w) => ({
      _id: w._id.toString(),
      date: w.date || formatInTimezone(w.createdAt, timeZone),
      workoutType: w.title || "Workout",
      duration: w.totalDuration ?? 0,
      exercisesCount: w.exercises?.length || 0,
    })),
    recentMeals: recentMeals.map((m) => ({
      _id: m._id.toString(),
      date: m.consumedDate || formatInTimezone(m.createdAt, timeZone),
      mealType: m.title || "Meal",
      totalCalories: m.totalCalories || 0,
    })),
  };

  return {
    stats,
    ...stats,
    profile: {
      goal: profile.fitnessGoal,
      isProfileComplete: profile.isProfileComplete,
      streak,
    },
    currentMetrics: metrics,
    charts: {
      weightTrend: bmiHistory.map((entry) => {
        const entryDate = entry.date || (entry as unknown as { createdAt?: Date }).createdAt || new Date();
        return {
          date: formatInTimezone(new Date(entryDate), timeZone),
          weight: entry.weight,
        };
      }),
      bmiTrend: bmiHistory.map((entry) => {
        const entryDate = entry.date || (entry as unknown as { createdAt?: Date }).createdAt || new Date();
        return {
          date: formatInTimezone(new Date(entryDate), timeZone),
          bmi: entry.bmi,
        };
      }),
    },
  };
}

export const GET = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    const userId = sessionUser.userId;
    const timeZone = getUserTimezone(req);

    const version = await getDashboardVersion(userId);
    const cacheKey = `dashboard:${userId}:v${version}:${timeZone}`;

    const { data: dashboardData } = await getCachedOrFetch(
      cacheKey,
      DASHBOARD_CACHE_TTL,
      () => computeDashboardStats(userId, timeZone)
    );

    return NextResponse.json(
      new ApiResponse(200, "Dashboard data retrieved successfully", dashboardData),
      { status: 200 }
    );
  })
);

