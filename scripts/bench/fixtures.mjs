import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Redis } from "ioredis";
const { getCompetitionWeek } = require("../../src/lib/leaderboard/calendar.ts");
const {
  User,
  Profile,
  Bmi,
  WaterLog,
  WorkoutLog,
  MealLog,
  CoachConversation,
  FoodItem,
  Exercise,
} = require("../../src/models/index.ts");
const {
  LeaderboardSettings,
} = require("../../src/models/leaderboardSettings.ts");
const {
  WeeklyLeaderboardEntry,
} = require("../../src/models/weeklyLeaderboardEntry.ts");

export const zones = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "Pacific/Auckland",
];
const id = (n) => new mongoose.Types.ObjectId(n.toString(16).padStart(24, "0"));
export const mongo = "mongodb://127.0.0.1:37110/fitpro-bench-test";
export const cache = "redis://127.0.0.1:16390";
export const anchor = new Date(process.env.BENCH_DATE + "T12:00:00Z");

export async function seed() {
  const { weekStart, weekEnd } = getCompetitionWeek(anchor);
  const redis = new Redis(cache);
  try {
    if (
      (await User.exists({})) ||
      (await redis.keys("*")).some((k) => !k.startsWith("cache:v:catalog:"))
    ) {
      throw Error("Fresh benchmark services required");
    }
    const food = await FoodItem.findOne({
      isActive: true,
      servingBasis: "per_100g",
    }).sort({ name: 1 });
    const exercise = await Exercise.findOne().sort({ name: 1 });
    if (!food || !exercise) throw Error("Catalog bootstrap incomplete");
    const password = crypto.randomUUID();
    const hash = await bcrypt.hash(password, 12);
    const users = Array.from({ length: 1000 }, (_, i) => ({
      _id: id(i + 1),
      email: "bench" + i + "@example.invalid",
      fullName: "Runner " + i,
      password: hash,
      isVerified: true,
      createdAt: anchor,
      updatedAt: anchor,
    }));
    const targets = {
      weeklyWorkoutGoal: 3,
      dailyProteinTarget: 120,
      dailyHydrationTarget: 2500,
    };
    const models = [
      User,
      Profile,
      LeaderboardSettings,
      WeeklyLeaderboardEntry,
      CoachConversation,
      WorkoutLog,
      MealLog,
      WaterLog,
      Bmi,
    ];
    await Promise.all(models.map((m) => m.init()));
    await User.insertMany(users);
    await Profile.insertMany(
      users.map(({ _id: user }) => ({
        user,
        dob: new Date("2000-01-01"),
        height: 175,
        weight: 70,
        isProfileComplete: true,
      })),
    );
    await LeaderboardSettings.insertMany(
      users.map(({ _id: user, fullName: displayName }) => ({
        user,
        displayName,
        optIn: true,
      })),
    );
    const scores = users.map(
      ({ _id: user, fullName: displayNameSnapshot }, i) => ({
        user,
        weekStart,
        weekEnd,
        displayNameSnapshot,
        isEligible: true,
        computedAt: anchor,
        scoreBasisPoints: 10000 - i * 10,
        displayScore: 100 - i / 10,
        targetSnapshot: targets,
        workoutComponent: 1 - i / 1000,
        proteinComponent: 1 - i / 1000,
        hydrationComponent: 1 - i / 1000,
      }),
    );
    await WeeklyLeaderboardEntry.insertMany(scores);
    await redis.zadd(
      "leaderboard:weekly:" + weekStart,
      ...scores.flatMap((s) => [s.scoreBasisPoints, String(s.user)]),
    );
    await CoachConversation.insertMany(
      users.map(({ _id: user }, i) => ({
        user,
        title: "Journal review",
        messages: [
          {
            role: "user",
            content:
              i % 2 ? "What was my last workout?" : "What did I eat today?",
            createdAt: anchor,
          },
          {
            role: "assistant",
            content: "Let's check your journal.",
            createdAt: anchor,
          },
        ],
      })),
    );
    const workout = {
      title: "Strength",
      totalDuration: 35,
      exercises: [{ exerciseId: exercise._id, sets: 3, reps: 10, weight: 5 }],
    };
    const meal = {
      title: "Lunch",
      mealType: "lunch",
      meals: [
        {
          foodItemId: food._id,
          quantity: 100,
          unit: "g",
          servingSize: "100 g",
        },
      ],
    };
    for (let start = 0; start < 1000; start += 50) {
      const batches = [[], [], [], []];
      for (let i = start; i < start + 50; i++) {
        for (let j = 0; j < 25; j++) {
          const date = new Date(
            +anchor - j * j * 86400000 - (i % 24) * 3600000,
          );
          const day = date.toISOString().slice(0, 10);
          const row = {
            _id: id(100000 + i * 25 + j),
            user: users[i]._id,
            createdAt: date,
            updatedAt: date,
          };
          batches[0].push({
            ...row,
            ...workout,
            date: day,
            totalDuration: 20 + ((i + j) % 60),
          });
          batches[1].push({
            ...row,
            ...meal,
            consumedDate: day,
            totalProtein: food.protein,
            totalCalories: food.calories,
            totalCarbs: food.carbs,
            totalFat: food.fat,
          });
          batches[2].push({ ...row, date, amountMl: 200 + (i % 300) });
          batches[3].push({
            ...row,
            date,
            height: 175,
            weight: 70 + j / 10,
            bmi: Math.round(((70 + j / 10) / 3.0625) * 10) / 10,
          });
        }
      }
      await Promise.all(
        [WorkoutLog, MealLog, WaterLog, Bmi].map((model, k) =>
          model.insertMany(batches[k]),
        ),
      );
    }
    const counts = Object.fromEntries(
      await Promise.all(
        models.map(async (m) => [m.modelName, await m.countDocuments()]),
      ),
    );
    if (Object.values(counts).some((n) => n !== 1000 && n !== 25000))
      throw Error("Incomplete fixture");
    return { users, password, workout, meal, counts };
  } finally {
    redis.disconnect();
  }
}
