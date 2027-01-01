import { ensureRedisConnected, getRedisClient } from "../redis/client";
import { logger } from "../logger";

// This is a fleet signal. A draining replica must never delete another replica's pulse.
const key = "fitpro:worker:heartbeat";

export async function publishHeartbeat() {
  try {
    if (!(await ensureRedisConnected())) throw new Error("Unavailable");
    await getRedisClient().set(key, "1", "EX", 35);
  } catch {
    logger.warn("Worker pulse unavailable", { event: "worker.heartbeat", outcome: "error" });
  }
}

export async function readHeartbeat() {
  try {
    if (!(await ensureRedisConnected())) return "unknown";
    return (await getRedisClient().get(key)) === "1" ? "recent" : "missing";
  } catch {
    return "unknown";
  }
}
