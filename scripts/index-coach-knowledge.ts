import "dotenv/config";
import mongoose from "mongoose";
import { chunks, knowledgeCollection, knowledgeIndex } from "../src/lib/ai/knowledge";
import { embedKnowledge, embeddingDimensions, embeddingModel, vectorHits, fuseKnowledge } from "../src/lib/ai/retrieval";

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error("MONGODB_URI is required");
  const connection = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    const db = connection.connection.db!;
    const collection = db.collection<{ _id: string; key: string; embedding: number[] }>(knowledgeCollection);
    if (process.argv.includes("--verify")) {
      for (const entry of chunks) {
        const hits = await vectorHits(entry.title, AbortSignal.timeout(15000));
        if (!fuseKnowledge([], hits).some(r => r.key === entry.key && r.ordinal === entry.ordinal)) {
          throw new Error("Vector verification failed");
        }
      }
      console.info("Verified vector-only retrieval for all current references");
      return;
    }
    for (const entry of chunks) {
      const embedding = await embedKnowledge(
        `${entry.title}\n${entry.text}`, "RETRIEVAL_DOCUMENT", AbortSignal.timeout(15000),
      );
      await collection.updateOne({ _id: entry.id }, { $set: { ...entry, model: embeddingModel, dimensions: embeddingDimensions, embedding } }, { upsert: true });
    }

    const indexes = await collection.listSearchIndexes(knowledgeIndex).toArray();
    if (indexes.length === 0) {
      await collection.createSearchIndex({
        name: knowledgeIndex,
        type: "vectorSearch",
        definition: { fields: [{ type: "vector", path: "embedding", numDimensions: embeddingDimensions, similarity: "cosine" },
          { type: "filter", path: "version" }, { type: "filter", path: "model" }] },
      });
    }
    console.info(`Indexed ${chunks.length} coach references. Wait for ${knowledgeIndex} to become queryable in Atlas.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  const failure = error as { name?: string; code?: unknown; status?: unknown };
  console.error("Coach indexing failed", { name: failure.name, code: failure.code, status: failure.status });
  process.exitCode = 1;
});
