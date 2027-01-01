import { connectDB } from "@/lib/db";
import { logger } from "@/lib/logger";
import { ensureRedisConnected, getRedisClient } from "@/lib/redis/client";

async function probe(service: "database" | "cache", check: () => Promise<boolean>) {
  const start = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let outcome = "error";
  try {
    const deadline = new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        outcome = "timeout";
        resolve(false);
      }, 1200);
    });
    const ok = await Promise.race([check(), deadline]);
    if (ok) outcome = "success";
    return ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    logger.info("Readiness check", {
      event: "dependency.probe",
      dependency: service,
      outcome,
      durationMs: performance.now() - start,
    });
  }
}

function inspect() {
  return Promise.all([
    probe("database", async () => {
      const { connection } = await connectDB();
      const result = await connection.db?.command({ ping: 1 }, { timeoutMS: 1100 });
      return result?.ok === 1;
    }),
    probe(
      "cache",
      async () => (await ensureRedisConnected()) && (await getRedisClient().ping()) === "PONG",
    ),
  ]);
}

// Share concurrent probes in this process. Never reuse a completed result.
let pending: ReturnType<typeof inspect> | undefined;

export async function GET() {
  pending ??= inspect().finally(() => {
    pending = undefined;
  });
  const [database, cache] = await pending;
  return Response.json(
    { status: !database ? "unhealthy" : cache ? "healthy" : "degraded" },
    { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
