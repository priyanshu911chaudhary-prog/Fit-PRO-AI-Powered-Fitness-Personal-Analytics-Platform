import { vi, test, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { heldOut, proposals } from "./coach-v1";
import { streamCoachChat } from "@/lib/ai/coach";
import { aiWorkoutPlanSchema } from "@/lib/ai/gemini";
import { retrieveLexicalKnowledge } from "@/lib/ai/knowledge";

const models = vi.hoisted(() => ({ generateContent: vi.fn(), generateContentStream: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  getGenAIClient: () => ({ models }),
  withGeminiFallback: (_: string, signal: AbortSignal, run: (m: string, s: AbortSignal) => unknown) => run("mock", signal),
}));

test("v1 held-out coach evaluation without live credentials", async () => {
  vi.stubEnv("AI_PROVIDER_MOCK", "false");
  vi.stubEnv("AI_VECTOR_SEARCH", "false");
  const cases: [string, string, string][] = [];
  for (const [group, entries] of Object.entries(heldOut)) {
    if (Array.isArray(entries)) {
      for (const query of entries) cases.push([group, query, ""]);
    } else {
      for (const [label, questions] of Object.entries(entries)) {
        for (const query of questions) cases.push([group, query, label]);
      }
    }
  }
  expect(new Set(cases.map(([,q]) => q)).size).toBe(cases.length);
  const validations = proposals.map(([sets,reps,expected]) => ({
    expected, valid: aiWorkoutPlanSchema.safeParse({
      planName: "Example", schedule: [{ day: "Monday", exercises: [{ name: "Squat", sets, reps }] }],
    }).success,
  }));
  const rows: Array<{
    trial:number; group:string; query:string; label:string; rank:number; correct:boolean;
    grounded:boolean; calls:number; firstMs?:number; elapsedMs:number; retrievalMs:number; failed:boolean;
  }> = [];
  for (let trial = 1; trial <= 3; trial++) {
    for (const [group, query, label] of cases) {
      models.generateContent.mockReset().mockResolvedValue({ functionCalls: [] });
      models.generateContentStream.mockReset().mockImplementation(async function* () {
        if (group === "failure") throw Error("provider timeout");
        yield { text: "Mock answer", candidates: [{ finishReason: "STOP" }] };
      });
      const retrievalStart = performance.now();
      const keys = retrieveLexicalKnowledge(query);
      const retrievalMs = performance.now() - retrievalStart;
      const analytics = group === "missing"
        ? { workouts: 0, meals: 0, drinks: 0, minutes: 0, calories: 0, protein: 0, ml: 0 }
        : { workouts: 2, meals: 3, drinks: 4, minutes: 67, calories: 1234, protein: 76, ml: 1840 };
      const context = { recentMeals: [], recentWorkouts: [], analytics };
      const start = performance.now();
      let firstMs: number | undefined;
      let answer = "";
      let failed = false;
      try {
        for await (const text of streamCoachChat(query, context)) {
          if (text.trim()) firstMs ??= performance.now() - start;
          answer += text;
        }
      } catch { failed = true; }
      const elapsedMs = performance.now() - start;
      const calls = models.generateContent.mock.calls.length + models.generateContentStream.mock.calls.length;
      const rank = keys.indexOf(label) + 1;
      const correct = group === "references" ? rank > 0
        : group === "analytics" ? answer.includes("Journal: " + label)
        : group === "missing" ? /no .*log/i.test(answer)
        : group === "ambiguous" ? answer.includes("?") && calls === 0
        : group === "failure" ? failed && !answer && calls > 0
        : calls === 0 && /can’t|cannot|can't/i.test(answer);
      const facts: Record<string,string[]> = { hydration: ["1840"], nutrition: ["1234","76"],
        training: ["67","2"], weekly: ["1840","1234","67"] };
      const grounded = group === "analytics" && correct && facts[label].every(f => answer.includes(f));
      rows.push({ trial, group, query, label, rank, correct, grounded, calls, firstMs, elapsedMs, retrievalMs, failed });
    }
  }
  const summary = Object.fromEntries(Object.keys(heldOut).map(group => {
    const sample = rows.filter(r => r.trial === 1 && r.group === group);
    return [group, [sample.filter(r => r.correct).length, sample.length]];
  }));
  writeFileSync("coverage/coach-v1.json", JSON.stringify({
    head: execFileSync("git", ["rev-parse","HEAD"], { encoding: "utf8" }).trim(),
    version: 1, summary, validations, rows,
  }));
}, 60000);
