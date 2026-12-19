import { Exercise } from "@/models/exercise";
import { FoodItem } from "@/models/foodItem";
import type { AIMealPlanOutput, AIWorkoutPlanOutput } from "./gemini";

function indexCatalog<T extends { name: string; aliases?: string[] }>(items: T[]) {
  const byName = new Map<string, T>();
  for (const item of items) {
    for (const alias of item.aliases ?? []) byName.set(alias.trim().toLowerCase(), item);
  }
  for (const item of items) byName.set(item.name.trim().toLowerCase(), item);
  return byName;
}

export async function mapAIExercisesToIds(schedule: AIWorkoutPlanOutput["schedule"]) {
  const catalog = indexCatalog(await Exercise.find({}, "name aliases").lean());
  return schedule.map(({ day, exercises }) => ({
    day,
    exercises: exercises.map((exercise) => ({
      ...exercise,
      exerciseId: catalog.get(exercise.name.trim().toLowerCase())?._id ?? null,
    })),
  }));
}

export async function mapAIMealsToIds(schedule: AIMealPlanOutput["schedule"]) {
  const catalog = indexCatalog(await FoodItem.find({ isActive: { $ne: false } }, "name aliases").lean());
  return schedule.map(({ day, meals }) => ({
    day,
    meals: meals.map((meal) => ({
      ...meal,
      foodItemId: catalog.get(meal.name.trim().toLowerCase())?._id ?? null,
    })),
  }));
}
