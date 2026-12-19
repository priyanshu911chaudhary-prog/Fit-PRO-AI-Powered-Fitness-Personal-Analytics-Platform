export const knowledgeCollection = "coach_knowledge";
export const knowledgeIndex = "coach_knowledge_vector";

export const coachKnowledge = [
  { key: "meal-log", title: "Meal logging and portions", keywords: "food foods meals calories macros protein serving portion grams nutrition", text: "Meal logging uses the food catalog and a selected quantity. Nutrition values depend on the catalog item's serving basis, such as per 100 g, per piece, or per serving. Confirm the serving basis before interpreting a macro total." },
  { key: "workout-log", title: "Workout logging and equipment", keywords: "exercise exercises workout gym sets reps lifting bodyweight dumbbell equipment training strength", text: "Use the workout catalog to find exercises by name, muscle group, or equipment. Workout logs record completed work. An AI plan is a suggestion and does not count as a completed workout." },
  { key: "hydration-log", title: "Water tracking", keywords: "water hydration hydrated drink intake bottle", text: "The Water page tracks logged intake. The dashboard compares that intake with the app's estimated daily target. Missing entries mean intake was not logged. They do not establish what the user drank." },
  { key: "progress", title: "Dashboard and BMI history", keywords: "dashboard progress trend history bmi tracking weight measurements", text: "The dashboard summarizes recorded activity and biometrics. BMI is a screening measure based on height and weight. It does not measure body composition or diagnose a health condition." },
  { key: "plans", title: "Workout and meal plans", keywords: "plans planning schedule routine recommendations suggestions", text: "Plans uses the profile's goal, equipment, experience, and dietary preferences to generate suggestions. A plan does not change the user's profile or write entries to their activity logs." },
  { key: "leaderboard", title: "Weekly leaderboard", keywords: "leaderboard rank ranking points privacy opt in", text: "The leaderboard is an opt-in weekly comparison based on the app's scoring rules and logged activities. Ranking is not a fitness assessment." },
];

export function retrieveLexicalKnowledge(query: string) {
  const words = new Set(query.toLowerCase().match(/[a-z0-9]+/g));
  return coachKnowledge.map((entry) => ({
    key: entry.key,
    score: entry.keywords.split(" ").filter((word) => words.has(word)).length,
  })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 2)
    .map(({ key }) => key);
}
