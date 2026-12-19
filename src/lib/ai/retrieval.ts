import mongoose from "mongoose";
import { getGenAIClient } from "./client";
import { coachKnowledge, knowledgeCollection, knowledgeIndex, retrieveLexicalKnowledge } from "./knowledge";
import { logger } from "@/lib/logger";

export const embeddingModel = "gemini-embedding-001";
export const embeddingDimensions = 768;

export async function embedKnowledge(text: string, task: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT", signal: AbortSignal) {
  const result = await getGenAIClient().models.embedContent({
    model: embeddingModel,
    contents: text,
    config: { taskType: task, outputDimensionality: embeddingDimensions, abortSignal: signal },
  });
  const values = result.embeddings?.[0]?.values;
  if (values?.length !== embeddingDimensions || !values.every(Number.isFinite)) {
    throw new Error("Gemini returned an invalid knowledge embedding");
  }
  const norm = Math.hypot(...values);
  if (!norm) throw new Error("Gemini returned a zero-vector embedding");
  return values.map((value) => value / norm);
}

export async function retrieveKnowledge(query: string, signal: AbortSignal) {
  const keys = retrieveLexicalKnowledge(query);
  const db = mongoose.connection.db;
  if (db && process.env.AI_VECTOR_SEARCH === "true") {
    try {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(3500)]);
      const queryVector = await embedKnowledge(query, "RETRIEVAL_QUERY", deadline);
      const matches = await db.collection(knowledgeCollection).aggregate<{ key: string }>([
        { $vectorSearch: { index: knowledgeIndex, path: "embedding", queryVector, exact: true, limit: 2 } },
        { $project: { _id: 0, key: 1 } },
      ], { signal: deadline, maxTimeMS: 1500 }).toArray();
      keys.push(...matches.map(({ key }) => key));
    } catch (error) {
      signal.throwIfAborted();
      logger.warn("Coach vector retrieval unavailable", { kind: (error as Error).name });
    }
  }

  return [...new Set(keys)].slice(0, 3).flatMap((key) => {
    const entry = coachKnowledge.find((item) => item.key === key);
    return entry ? [{ source: entry.title, text: entry.text }] : [];
  });
}
