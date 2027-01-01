import { getRedisClient, ensureRedisConnected } from "@/lib/redis/client";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { startWorkers } from "@/workers";
import { connectDB } from "@/lib/db";
import { closeQueueConnections } from "@/lib/queues/jobs";

describe("Worker Lifecycle and Graceful Shutdown", () => {
  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await closeQueueConnections();
  });

  it("initializes workers and shuts them down cleanly", async () => {
    const running = await startWorkers();
    expect(running.emailWorker).toBeDefined();
    expect(running.leaderboardWorker).toBeDefined();
    expect(typeof running.shutdown).toBe("function");

    const redis = getRedisClient();
    await ensureRedisConnected(redis);
    const ttl = await redis.ttl("fitpro:worker:heartbeat");

    // Test graceful shutdown
    const closing = running.shutdown();
    expect(running.shutdown()).toBe(closing);
    await expect(closing).resolves.toBeUndefined();
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(35);
  }, 15000);
});
