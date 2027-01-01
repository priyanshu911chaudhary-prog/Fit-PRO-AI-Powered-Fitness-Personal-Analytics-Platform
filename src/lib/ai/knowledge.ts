import { createHash } from "node:crypto";

export const knowledgeVersion = "v2";
export const knowledgeCollection = "coach_knowledge";
export const knowledgeIndex = "coach_knowledge_vector_v2";

export const coachKnowledge = [
  { key: "meal-log", title: "Meal logging and portions", keywords: "food foods meals calories macros protein serving portion grams nutrition breakfast lunch dinner carbohydrate fat eat ate snack", text: "Meal logging uses the food catalog and a selected quantity. Nutrition values depend on the catalog item's serving basis, such as per 100 g, per piece, or per serving. Confirm the serving basis before interpreting a macro total." },
  { key: "workout-log", title: "Workout logging and equipment", keywords: "exercise exercises workout gym sets reps lifting bodyweight dumbbell equipment training strength muscle squat session rep", text: "Use the workout catalog to find exercises by name, muscle group, or equipment. Workout logs record completed work. An AI plan is a suggestion and does not count as a completed workout." },
  { key: "hydration-log", title: "Water tracking", keywords: "water hydration hydrated drink intake bottle fluid glass drank ml liter litre", text: "The Water page tracks logged intake. The dashboard compares that intake with the app's estimated daily target. Missing entries mean intake was not logged. They do not establish what the user drank." },
  { key: "progress", title: "Dashboard and BMI history", keywords: "dashboard progress trend history bmi tracking weight measurements height composition biometric", text: "The dashboard summarizes recorded activity and biometrics. BMI is a screening measure based on height and weight. It does not measure body composition or diagnose a health condition." },
  { key: "plans", title: "Workout and meal plans", keywords: "plans planning schedule routine recommendations suggestions preference generate suggestion", text: "Plans uses the profile's goal, equipment, experience, and dietary preferences to generate suggestions. A plan does not change the user's profile or write entries to their activity logs." },
  { key: "leaderboard", title: "Weekly leaderboard", keywords: "leaderboard rank ranking points privacy opt comparison score competition", text: "The leaderboard is an opt-in weekly comparison based on the app's scoring rules and logged activities. Ranking is not a fitness assessment." },
];


export function chunkText(text: string) {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > 512) {
    const prefix = rest.slice(0, 512);
    const end = prefix.lastIndexOf(". ") + 1 || prefix.lastIndexOf(" ");
    const length = end > 0 ? end : 512;
    parts.push(rest.slice(0, length));
    rest = rest.slice(length).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

export const chunks = coachKnowledge.flatMap(entry => chunkText(entry.text).map((text, ordinal) => ({
  ...entry, text, ordinal, version: knowledgeVersion,
  id: [knowledgeVersion, entry.key, ordinal, createHash("sha256").update(entry.title + "\n" + text).digest("hex")].join("/"),
})));

function terms(text: string) {
  return new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(w =>
    w.length > 3 && !w.endsWith("ss") ? w.replace(/s$/, "") : w));
}

const index = coachKnowledge.map(({key, keywords, title}) => ({
  key, words: terms(keywords), heading: terms(title),
}));

export function retrieveLexicalKnowledge(query: string) {
  const words = terms(query);
  return index.map(({key, words: vocabulary, heading}) => {
    let score = 0;
    for (const term of vocabulary) {
      if (words.has(term)) score += heading.has(term) ? 2 : 1;
    }
    return { key, score };
  }).filter(hit => hit.score >= 1).sort((a,b) => b.score - a.score).slice(0,2).map(hit => hit.key);
}
