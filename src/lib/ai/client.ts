import { GoogleGenAI } from "@google/genai";
import { ApiError } from "@/lib/api/api-error";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export function getGenAIClient() {
  if (!env.GEMINI_API_KEY) throw new ApiError(503, "AI is unavailable until the server is configured.");
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
}

export async function withGeminiFallback<T>(
  operation: string,
  signal: AbortSignal,
  run: (model: string, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const models = new Set([env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite"]);
  for (const model of models) {
    signal.throwIfAborted();
    try {
      return await run(model, AbortSignal.any([signal, AbortSignal.timeout(18000)]));
    } catch (error) {
      signal.throwIfAborted();
      const status = (error as { status?: number }).status;
      logger.warn("Gemini request failed", { operation, model, status, kind: error instanceof Error ? error.name : "Unknown" });
      if (status === 401 || status === 403) break;
    }
  }
  throw new ApiError(503, "The AI service is temporarily unavailable. Please try again.");
}
