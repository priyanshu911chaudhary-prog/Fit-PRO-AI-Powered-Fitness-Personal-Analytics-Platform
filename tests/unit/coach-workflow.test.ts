import { logger } from "@/lib/logger";
import { FinishReason } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";

const models = vi.hoisted(() => ({ generateContent: vi.fn(), generateContentStream: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  getGenAIClient: () => ({ models }),
  withGeminiFallback: (_operation: string, signal: AbortSignal, run: (model: string, signal: AbortSignal) => unknown) =>
    run("test-model", signal),
}));

import { executeCoachCalls, generateCoachChatJSON, streamCoachChat } from "@/lib/ai/coach";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("Coach workflow", () => {
  it("grounds the reply in a relevant reference and the selected journal tool", async () => {
    vi.stubEnv("AI_VECTOR_SEARCH", "false");
    vi.stubEnv("AI_PROVIDER_MOCK", "false");
    models.generateContent.mockResolvedValue({ functionCalls: [{ name: "recent_workouts" }] });
    models.generateContentStream.mockResolvedValue((async function* () {
      yield { text: "One logged workout.", usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 3 }, candidates: [{ finishReason: FinishReason.STOP }] };
    })());

    const log = vi.spyOn(logger, "info");
    const reply = await generateCoachChatJSON("Show my recent workout", {
      recentWorkouts: [{ title: "Saturday session", totalDuration: 30 }],
      recentMeals: [{ title: "Private lunch", totalCalories: 500 }],
    }, []);

    expect(reply).toBe("One logged workout.");
    expect(log).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      event: "ai.stream", inputTokens: 9, outputTokens: 3, durationMs: expect.any(Number),
    }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("Saturday session");
    log.mockRestore();
    const [request] = models.generateContentStream.mock.calls[0];
    expect(request.contents[0].parts[0].text).toContain("Saturday session");
    expect(request.contents[0].parts[0].text).toContain("Workout logging and equipment");
    expect(request.contents[0].parts[0].text).not.toContain("Private lunch");
  });

  it("accepts only registered read tools with their declared arguments", async () => {
    await expect(executeCoachCalls([
      { name: "recent_meals", args: { userId: "someone else" } },
      { name: "delete_workout" },
    ], {})).resolves.toEqual([]);
  });

  it("keeps explicit journal queries grounded if model tool selection fails", async () => {
    vi.stubEnv("AI_VECTOR_SEARCH", "false");
    vi.stubEnv("AI_PROVIDER_MOCK", "false");
    models.generateContent.mockRejectedValue(new Error("Provider unavailable"));
    models.generateContentStream.mockResolvedValue((async function* () {
      yield { text: "Your last workout took 37 minutes.", candidates: [{ finishReason: FinishReason.STOP }] };
    })());

    await generateCoachChatJSON("How long was my last workout?", {
      recentWorkouts: [{ title: "Test workout", totalDuration: 37 }],
      recentMeals: [{ title: "Test meal", totalCalories: 510 }],
    }, []);
    const [request] = models.generateContentStream.mock.calls[0];
    expect(request.contents[0].parts[0].text).toContain("Test workout");
    expect(request.contents[0].parts[0].text).not.toContain("Test meal");
  });

  it("rejects a truncated live answer after yielding its first chunk", async () => {
    vi.stubEnv("AI_VECTOR_SEARCH", "false");
    vi.stubEnv("AI_PROVIDER_MOCK", "false");
    models.generateContent.mockResolvedValue({ functionCalls: [] });
    models.generateContentStream.mockResolvedValue((async function* () {
      yield { text: "Incomplete", candidates: [{ finishReason: FinishReason.MAX_TOKENS }] };
    })());

    const answer = streamCoachChat("Show my profile", {});
    await expect(answer.next()).resolves.toMatchObject({ value: "Incomplete", done: false });
    await expect(answer.next()).rejects.toThrow("incomplete");
    expect(models.generateContentStream).toHaveBeenCalledTimes(1);
  });
});
