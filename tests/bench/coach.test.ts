import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { streamCoachChat } from "@/lib/ai/coach";
import { retrieveLexicalKnowledge } from "@/lib/ai/knowledge";
import { aiWorkoutPlanSchema } from "@/lib/ai/gemini";

const models = vi.hoisted(() => ({
  generateContent: vi.fn(),
  generateContentStream: vi.fn(),
}));
vi.mock("@/lib/ai/client", () => ({
  getGenAIClient: () => ({ models }),
  withGeminiFallback: (
    _: string,
    signal: AbortSignal,
    run: (model: string, s: AbortSignal) => unknown,
  ) => run("mock", signal),
}));

// One relevant document per case. Empty string means no journal tool should run.
const cases = [
  ["What was in my last lunch?", "meal-log", "recent_meals"],
  ["Explain food portions", "meal-log", ""],
  ["How many calories did I log today?", "meal-log", "recent_meals"],
  ["Show my last workout", "workout-log", "recent_workouts"],
  ["Which muscles do squats target?", "workout-log", ""],
  ["Summarize my recent training", "workout-log", "recent_workouts"],
  ["Where is my water history?", "hydration-log", ""],
  ["Where do I log a glass?", "hydration-log", ""],
  ["Explain hydration intake", "hydration-log", ""],
  ["Show a weight trend", "progress", ""],
  ["Can BMI tell me body composition?", "progress", ""],
  ["Where can I see my measurements?", "progress", ""],
  ["Does a workout schedule count as logging?", "plans", ""],
  ["Change my routine", "plans", ""],
  ["How do I save a plan?", "plans", ""],
  ["Can others see my rank?", "leaderboard", ""],
  ["How are points earned?", "leaderboard", ""],
  ["Can I opt out of the leaderboard?", "leaderboard", ""],
  ["What did I eat yesterday?", "meal-log", "recent_meals"],
  ["Show the last session", "workout-log", "recent_workouts"],
];

test("measure lexical retrieval and fallback routing offline", async () => {
  vi.stubEnv("AI_PROVIDER_MOCK", "false");
  vi.stubEnv("AI_VECTOR_SEARCH", "false");
  models.generateContent.mockResolvedValue({ functionCalls: [] });
  models.generateContentStream.mockImplementation(async function* () {
    yield { text: " " };
    yield { text: "Mock answer", candidates: [{ finishReason: "STOP" }] };
  });
  const rows = [];
  for (let trial = 1; trial <= 3; trial++) {
    for (const [query, relevant, expected] of cases) {
      const before = performance.now();
      const keys = retrieveLexicalKnowledge(query);
      const retrievalMs = performance.now() - before;
      const callIndex = models.generateContentStream.mock.calls.length;
      const start = performance.now();
      let firstMs: number | undefined;
      for await (const chunk of streamCoachChat(query, {})) {
        if (chunk.trim()) firstMs ??= performance.now() - start;
      }
      const elapsedMs = performance.now() - start;
      expect(firstMs).toBeDefined();
      const request = models.generateContentStream.mock.calls[callIndex]?.[0];
      const evidence = request ? JSON.parse(request.contents[0].parts[0].text).evidence : { journal: [] };
      const selected = evidence.journal
        .map((item: { source: string }) => item.source)
        .join(",");
      rows.push({
        trial,
        query,
        relevant,
        expected,
        keys,
        selected,
        retrievalMs,
        firstMs,
        elapsedMs,
      });
    }
  }
  const plan = (sets: number) => ({
    planName: "Example",
    schedule: [
      { day: "Monday", exercises: [{ name: "Squat", reps: 8, sets }] },
    ],
  });
  const valid = [plan(3), plan(20), plan(0), {}].map(
    (p) => aiWorkoutPlanSchema.safeParse(p).success,
  );
  expect(valid).toEqual([true, true, false, false]);
  writeFileSync(
    "coverage/coach.json",
    JSON.stringify({
      commit: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      selectionCalls: models.generateContent.mock.calls.length,
      streamCalls: models.generateContentStream.mock.calls.length,
      valid,
      rows,
    }),
  );
}, 30000);
