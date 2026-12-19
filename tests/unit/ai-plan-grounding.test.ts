import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogExercises } from "@/lib/catalog/exercise-catalog-data";
import { catalogFoods } from "@/lib/catalog/food-catalog-data";
import { calculateItemNutrients } from "@/lib/nutrition-engine";

const mocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
  getCachedExerciseCatalog: vi.fn(),
  getCachedFoodCatalog: vi.fn(),
}));

vi.mock("@/lib/catalog/cached-catalog", () => mocks);
vi.mock("@/lib/ai/client", () => ({
  getGenAIClient: () => ({ models: { generateContent: mocks.generateContent } }),
  withGeminiFallback: (_operation: string, signal: AbortSignal, run: (model: string, signal: AbortSignal) => unknown) =>
    run("test-model", signal),
}));

import { generateMealPlanAI, generateWorkoutPlanAI } from "@/lib/ai/gemini";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("AI_PROVIDER_MOCK", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("Catalog-grounded AI plans", () => {
  it("rejects a workout selection that requires unavailable equipment", async () => {
    const bodyweight = catalogExercises.find(({ equipment }) => equipment === "bodyweight")!;
    const gym = catalogExercises.find(({ equipment }) => equipment === "barbell")!;
    mocks.getCachedExerciseCatalog.mockResolvedValue([{ _id: "bodyweight", ...bodyweight }, { _id: "gym", ...gym }]);
    const day = { exercises: [{ id: 1, sets: 3, reps: 10 }] };
    mocks.generateContent.mockResolvedValue({ text: JSON.stringify({ planName: "Workout", schedule: [day, day, day] }) });

    await expect(generateWorkoutPlanAI({ fitnessGoal: "general_fitness", equipmentAvailable: [] }))
      .rejects.toThrow("outside the user's equipment catalog");
  });

  it("computes meal nutrition from the catalog and validated portion", async () => {
    const food = catalogFoods.find(({ dietaryPreference, defaultQuantity }) => dietaryPreference === "vegan" && defaultQuantity === 100)!;
    mocks.getCachedFoodCatalog.mockResolvedValue([{ _id: "food", ...food }]);
    const item = { id: 0, portions: 1.5, calories: 1 };
    const day = { meals: [item, item, item] };
    mocks.generateContent.mockResolvedValue({ text: JSON.stringify({ planName: "Meals", schedule: [day, day, day] }) });

    const plan = await generateMealPlanAI({ fitnessGoal: "general_fitness", dietaryPreference: "vegan" });
    const expected = calculateItemNutrients(food, 150, food.servingUnit);
    expect(plan.schedule[0].meals[0]).toMatchObject({ name: food.name, servingSize: `150 ${food.servingUnit}`, calories: expected.calories });
  });
});
