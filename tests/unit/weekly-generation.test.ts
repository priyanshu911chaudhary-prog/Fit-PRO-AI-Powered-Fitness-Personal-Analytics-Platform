import { expect, it, vi } from "vitest";
import { chooseTactic } from "@/lib/ai/weekly-workflow";

const generateContent = vi.hoisted(()=>vi.fn());
vi.mock("@/lib/env",()=>({env:{GEMINI_API_KEY:"fixture",GEMINI_MODEL:"mock"}}));
vi.mock("@/lib/ai/client",()=>({getGenAIClient:()=>({models:{generateContent}})}));

it("accepts only a complete tactic and falls back without trusting model numbers or prose",async () => {
  vi.stubEnv("AI_PROVIDER_MOCK","false");
  const counts = {meal:1,water:1,workout:1};
  const run = (signal=AbortSignal.timeout(1000)) => chooseTactic({focus:"meal",target:2,
    earlier:counts,previous:counts,adherence:null,from:"2026-12-07",through:"2026-12-20"}, "reference",signal);
  try {
    for (const [text,reason,provider] of [
      ['{"tactic":"review"}',"STOP","gemini"],
      ['{"tactic":"review","target":100}',"STOP","local"],
      ['{"tactic":"reminder"}',"MAX_TOKENS","local"],
      ["free text","STOP","local"],
    ]) {
      generateContent.mockResolvedValueOnce({text,candidates:[{finishReason:reason}]});
      expect((await run()).provider).toBe(provider);
    }
    generateContent.mockRejectedValueOnce(new Error("outage"));
    expect(await run()).toEqual({provider:"local",tactic:"routine"});
    await expect(run(AbortSignal.abort())).rejects.toThrow();
  } finally {vi.unstubAllEnvs();}
});
