import { z } from "zod";
import { ApiError } from "@/lib/api/api-error";
import { getCachedExerciseCatalog, getCachedFoodCatalog } from "@/lib/catalog/cached-catalog";
import { catalogExercises } from "@/lib/catalog/exercise-catalog-data";
import { catalogFoods } from "@/lib/catalog/food-catalog-data";
import { calculateItemNutrients } from "@/lib/nutrition-engine";
import { getGenAIClient, withGeminiFallback } from "./client";

export const aiWorkoutPlanSchema = z.object({
  planName: z.string().trim().min(1).max(120),
  schedule: z
    .array(
      z.object({
        day: z.string().trim().min(1).max(120),
        exercises: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(120),
              sets: z.number().int().min(1).max(20),
              reps: z.number().int().min(1).max(100),
            })
          )
          .min(1).max(12),
      })
    )
    .min(1).max(7),
});

export const aiMealPlanSchema = z.object({
  planName: z.string().trim().min(1).max(120),
  schedule: z
    .array(
      z.object({
        day: z.string().trim().min(1).max(120),
        meals: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(120),
              servingSize: z.string().trim().min(1).max(120).default("1 serving"),
              calories: z.number().min(0).max(3000),
              protein: z.number().min(0).max(200),
              carbs: z.number().min(0).max(300),
              fat: z.number().min(0).max(150),
            })
          )
          .min(1).max(12),
      })
    )
    .min(1).max(7),
});

export type AIWorkoutPlanOutput = z.infer<typeof aiWorkoutPlanSchema>;
export type AIMealPlanOutput = z.infer<typeof aiMealPlanSchema>;

export interface AIChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface JournalTotals {
  workouts: number;
  minutes: number;
  meals: number;
  calories: number;
  protein: number;
  drinks: number;
  ml: number;
}

export interface AICoachContext {
  analytics?: JournalTotals;
  profile?: {
    fitnessGoal?: string;
    dietaryPreference?: string;
    activityLevel?: string;
    experienceLevel?: string;
    equipmentAvailable?: string[];
  };
  bmi?: {
    bmi?: number;
    category?: string;
  };
  recentWorkouts?: Array<{ title: string; totalDuration: number }>;
  recentMeals?: Array<{ title: string; totalCalories: number }>;
}

export const HEALTH_DISCLAIMER =
  "⚠️ Medical Disclaimer: I am an AI fitness assistant, not a doctor, licensed dietitian, or certified medical professional. The recommendations provided are for general wellness purposes only. Please consult a qualified physician before starting any new diet or intense exercise regimen.";

type WorkoutPlanProfile = { fitnessGoal: string; equipmentAvailable?: string[]; experienceLevel?: string };
type MealPlanProfile = { fitnessGoal: string; dietaryPreference?: string };

export interface AIPlanProvider {
  generateWorkoutPlan(profile: WorkoutPlanProfile, signal?: AbortSignal): Promise<string>;
  generateMealPlan(profile: MealPlanProfile, signal?: AbortSignal): Promise<string>;
}

const selectionHeader = { planName: z.string().trim().min(1).max(120) };
const workoutSelection = z.object({
  ...selectionHeader,
  schedule: z.array(z.object({
    exercises: z.array(z.object({
      id: z.number().int().nonnegative(),
      sets: z.number().int().min(1).max(5),
      reps: z.number().int().min(1).max(50),
    })).min(1).max(8),
  })).length(3),
});
const mealSelection = z.object({
  ...selectionHeader,
  schedule: z.array(z.object({
    meals: z.array(z.object({
      id: z.number().int().nonnegative(),
      portions: z.number().min(0.25).max(3),
    })).min(3).max(12),
  })).length(3),
});

async function generateSelection<Selection, Plan>(
  operation: string,
  schema: z.ZodType<Selection>,
  instruction: string,
  data: object,
  assemble: (selection: Selection) => Plan,
  signal?: AbortSignal,
) {
  const ai = getGenAIClient();
  const timeout = AbortSignal.timeout(40000);
  return withGeminiFallback(operation, signal ? AbortSignal.any([signal, timeout]) : timeout, async (model, abortSignal) => {
    const answer = await ai.models.generateContent({
      model,
      contents: JSON.stringify(data),
      config: {
        systemInstruction: instruction,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema, { target: "draft-7" }),
        maxOutputTokens: 4096,
        abortSignal,
      },
    });
    if (answer.candidates?.[0]?.finishReason && answer.candidates[0].finishReason !== "STOP") throw new Error("Incomplete plan");
    return JSON.stringify(assemble(schema.parse(JSON.parse(answer.text || ""))));
  });
}

class GoogleGenAIPlanProvider implements AIPlanProvider {
  async generateWorkoutPlan(profile: WorkoutPlanProfile, signal?: AbortSignal): Promise<string> {
    const allowedEquipment = new Set(["bodyweight", ...(profile.equipmentAvailable ?? [])]);
    const curated = new Set(catalogExercises.map(({ name }) => name));
    const options = (await getCachedExerciseCatalog()).filter((exercise) =>
      curated.has(exercise.name) && allowedEquipment.has(exercise.equipment),
    );
    if (options.length === 0) throw new ApiError(503, "The exercise catalog is unavailable.");
    return generateSelection("workout_plan", workoutSelection,
      "Create a three-day general fitness plan from the supplied exercises. Select exercises by their listed integer IDs, including ID 0 if useful. Match volume to the user's experience and avoid extreme workload or medical advice.",
      { profile, options: options.map(({ name, category, targetMuscle, equipment }, id) => ({ id, name, category, targetMuscle, equipment })) },
      ({ planName, schedule }) => ({
        planName,
        schedule: schedule.map(({ exercises }, index) => ({
          day: "Day " + (index + 1),
          exercises: exercises.map(({ id, sets, reps }) => {
            const item = options[id];
            if (!item) throw new Error("Exercise is outside the user's equipment catalog");
            return { name: item.name, sets, reps };
          }),
        })),
      }), signal);
  }

  async generateMealPlan(profile: MealPlanProfile, signal?: AbortSignal): Promise<string> {
    const curated = new Set(catalogFoods.map(({ name }) => name));
    const preference = profile.dietaryPreference;
    const labeledDiets: Record<string, string[]> = {
      vegan: ["vegan"],
      vegetarian: ["vegan", "vegetarian"],
      pescatarian: ["vegan", "vegetarian", "pescatarian"],
    };
    const allowedLabels = preference ? labeledDiets[preference] : undefined;
    const options = (await getCachedFoodCatalog()).filter((food) =>
      curated.has(food.name) && (!allowedLabels || allowedLabels.includes(food.dietaryPreference ?? "")),
    );
    if (options.length === 0) throw new ApiError(503, "The food catalog has no entries for this dietary preference.");
    return generateSelection("meal_plan", mealSelection,
      "Create three days of varied, balanced general meal suggestions. Consider the user's dietary preference. Select foods by their listed integer IDs, including ID 0 if useful. Portions are multiples of the catalog portion shown and nutrition is stated per catalog serving basis. Do not prescribe a restrictive calorie target or give medical advice.",
      { profile, options: options.map(({ name, mealType, defaultQuantity, servingBasis, servingUnit, carbs, fat }, id) => ({
        id, name, mealType, defaultQuantity, servingBasis, servingUnit, carbs, fat,
      })) },
      ({ planName, schedule }) => aiMealPlanSchema.parse({
        planName,
        schedule: schedule.map(({ meals }, index) => ({
          day: "Day " + (index + 1),
          meals: meals.map(({ id, portions }) => {
            const food = options[id];
            if (!food || !food.servingUnit || !food.defaultQuantity) throw new Error("Food lacks a supported catalog portion");
            const quantity = Number((food.defaultQuantity * portions).toFixed(2));
            const { calories, protein, carbs, fat } = calculateItemNutrients(food, quantity, food.servingUnit);
            return { name: food.name, servingSize: quantity + " " + food.servingUnit, calories, protein, carbs, fat };
          }),
        })),
      }), signal);
  }
}

class DeterministicMockPlanProvider implements AIPlanProvider {
  async generateWorkoutPlan(profile: {
    fitnessGoal: string;
    equipmentAvailable?: string[];
    experienceLevel?: string;
  }): Promise<string> {
    return JSON.stringify({
      planName: `Deterministic 3-Day ${profile.fitnessGoal || "General"} Blueprint`,
      schedule: [
        {
          day: "Day 1",
          exercises: [
            { name: "Push-ups", sets: 3, reps: 12 },
            { name: "Bodyweight Squat", sets: 3, reps: 15 },
          ],
        },
        {
          day: "Day 2",
          exercises: [{ name: "Plank", sets: 3, reps: 30 }],
        },
        {
          day: "Day 3",
          exercises: [{ name: "Pull-ups", sets: 3, reps: 8 }],
        },
      ],
    });
  }

  async generateMealPlan(profile: {
    fitnessGoal: string;
    dietaryPreference?: string;
  }): Promise<string> {
    return JSON.stringify({
      planName: `Deterministic 3-Day ${profile.dietaryPreference || "Balanced"} Fuel Protocol`,
      schedule: [
        {
          day: "Day 1",
          meals: [
            {
              name: "Oatmeal with Protein Powder",
              servingSize: "1 bowl",
              calories: 420,
              protein: 32,
              carbs: 54,
              fat: 8,
            },
            {
              name: "Grilled Chicken Breast with Brown Rice",
              servingSize: "1 plate",
              calories: 550,
              protein: 45,
              carbs: 50,
              fat: 10,
            },
          ],
        },
        {
          day: "Day 2",
          meals: [
            {
              name: "Greek Yogurt with Berries",
              servingSize: "1 cup",
              calories: 250,
              protein: 22,
              carbs: 30,
              fat: 4,
            },
          ],
        },
        {
          day: "Day 3",
          meals: [
            {
              name: "Salmon Fillet with Quinoa",
              servingSize: "1 plate",
              calories: 600,
              protein: 40,
              carbs: 45,
              fat: 18,
            },
          ],
        },
      ],
    });
  }
}

const defaultGoogleProvider = new GoogleGenAIPlanProvider();
const defaultMockProvider = new DeterministicMockPlanProvider();
let customPlanProvider: AIPlanProvider | null = null;

/**
 * Register a test-only AI Plan Provider.
 * Enforces strict fail-closed guard: prohibited in production environment.
 */
export function setAIPlanProvider(provider: AIPlanProvider | null): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Security violation: Mock AI plan provider cannot be registered in production environment");
  }
  customPlanProvider = provider;
}

/**
 * Resolves the active AI Plan Provider.
 * In production, strictly enforces GoogleGenAIPlanProvider.
 */
export function getAIPlanProvider(): AIPlanProvider {
  if (process.env.NODE_ENV === "production") {
    if (customPlanProvider) {
      throw new Error("Security violation: Custom AI plan provider is strictly prohibited in production");
    }
    return defaultGoogleProvider;
  }

  if (customPlanProvider) {
    return customPlanProvider;
  }

  if (process.env.AI_PROVIDER_MOCK === "true" || process.env.NODE_ENV === "test") {
    return defaultMockProvider;
  }

  return defaultGoogleProvider;
}

/**
 * Generate a personalized 3-day workout plan using Gemini with structured JSON validation
 */
export async function generateWorkoutPlanAI(profile: {
  fitnessGoal: string;
  equipmentAvailable?: string[];
  experienceLevel?: string;
}, signal?: AbortSignal): Promise<AIWorkoutPlanOutput> {
  const provider = getAIPlanProvider();
  const rawText = await provider.generateWorkoutPlan(profile, signal);
  const text = rawText.replace(/```json/gi, "").replace(/```/gi, "").trim();
  const parsed = JSON.parse(text);
  return aiWorkoutPlanSchema.parse(parsed);
}

/**
 * Generate a personalized 3-day meal plan using Gemini with structured JSON validation
 */
export async function generateMealPlanAI(profile: {
  fitnessGoal: string;
  dietaryPreference?: string;
}, signal?: AbortSignal): Promise<AIMealPlanOutput> {
  const provider = getAIPlanProvider();
  const rawText = await provider.generateMealPlan(profile, signal);
  const text = rawText.replace(/```json/gi, "").replace(/```/gi, "").trim();
  const parsed = JSON.parse(text);
  return aiMealPlanSchema.parse(parsed);
}
