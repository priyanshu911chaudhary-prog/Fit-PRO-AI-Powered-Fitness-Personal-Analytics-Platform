import mongoose from "mongoose";
import { getGenAIClient } from "./client";
import { chunks, knowledgeVersion, knowledgeCollection, knowledgeIndex, retrieveLexicalKnowledge } from "./knowledge";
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

type Hit = { id: string; score: number };

// Reciprocal rank fusion. Match IDs against the bundled corpus, never forward DB text.
export function fuseKnowledge(keys: string[], hits: Hit[]) {
  const ranks = new Map<string, number>();
  function add(id: string, rank: number) {
    ranks.set(id, (ranks.get(id) ?? 0) + 1 / (10 + rank));
  }
  keys.forEach((key, rank) => {
    const entry = chunks.find(chunk => chunk.key === key);
    if (entry) add(entry.id, rank);
  });
  hits.filter(hit => hit.score >= 0.75 && hit.score <= 1 && chunks.some(c => c.id === hit.id))
    .sort((a,b) => b.score - a.score).forEach(({id}, rank) => add(id, rank));
  return [...ranks].sort((a,b) => b[1]-a[1]).slice(0,3).map(([id]) => {
    const {title, text, version, key, ordinal} = chunks.find(c => c.id === id)!;
    return {source: title, text, version, key, ordinal};
  });
}

export async function vectorHits(query: string, signal: AbortSignal) {
  const db = mongoose.connection.db;
  if (!db) throw new Error("Missing Atlas connection");
  const queryVector = await embedKnowledge(query, "RETRIEVAL_QUERY", signal);
  return db.collection(knowledgeCollection).aggregate<Hit>([
    { $vectorSearch: { index: knowledgeIndex, path: "embedding", queryVector, exact: true, limit: 4,
      filter: { version: knowledgeVersion, model: embeddingModel } } },
    { $project: { _id: 0, id: "$_id", score: { $meta: "vectorSearchScore" } } },
  ], { signal, maxTimeMS: 1500 }).toArray();
}

export async function retrieveKnowledge(query: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const keys = retrieveLexicalKnowledge(query);
  if (process.env.AI_VECTOR_SEARCH === "true") {
    try {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(3500)]);
      return fuseKnowledge(keys, await vectorHits(query, deadline));
    } catch (error) {
      signal.throwIfAborted();
      logger.warn("Coach vector retrieval unavailable", { kind: (error as Error).name });
    }
  }
  return fuseKnowledge(keys, []);
}
