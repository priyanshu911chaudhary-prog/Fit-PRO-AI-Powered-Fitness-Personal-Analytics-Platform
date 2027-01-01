import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";
import { Queue, Worker } from "bullmq";

assert.equal(process.env.MONGODB_URI, "mongodb://127.0.0.1:37110/fitpro-bench-test");
assert.equal(process.env.REDIS_URL, "redis://127.0.0.1:16390");
assert.equal(process.env.EMAIL_PROVIDER, "mock");
const require = createRequire(import.meta.url);
const { leaderboardProcessor } = require("../../src/workers/processors/leaderboard.processor.ts");
const { notificationProcessor } = require("../../src/workers/processors/notification.processor.ts");
const { ensureRedisConnected, closeRedisConnection } = require("../../src/lib/redis/client.ts");
const { closeQueueConnections } = require("../../src/lib/queues/jobs.ts");
const { QUEUE_NAMES, NOTIFICATION_JOBS, LEADERBOARD_JOBS } = require("../../src/lib/queues/definitions.ts");
const connection = { host: "127.0.0.1", port: 16390 };
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const report = { head: git("rev-parse", "HEAD"), source: git("write-tree", "--prefix=src/"),
  image: process.env.BENCH_IMAGE, started: new Date(), queues: {} };
const workers = [];
const queues = [];
const round = x => +x.toFixed(2);
function stats(samples) {
  // No latency distribution exists when the producer avoided all score jobs.
  if (!samples.length) return [];
  samples.sort((a,b) => a-b);
  return [.5,.95,.99].map(p => round(samples[Math.ceil(samples.length*p)-1]));
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  assert.equal(await db.collection("users").countDocuments({ email: /^bench\d+@example\.invalid$/ }), 1000);
  assert.ok(await ensureRedisConnected());
  const streams = [
    [QUEUE_NAMES.NOTIFICATIONS, notificationProcessor, NOTIFICATION_JOBS.EVALUATE_ACTIVITY_EVENT],
    [QUEUE_NAMES.LEADERBOARD, leaderboardProcessor, LEADERBOARD_JOBS.RECALCULATE_USER_SCORE],
  ];
  const completed = [];
  let injected = 0;
  for (const [name, processor, type] of streams) {
    const queue = new Queue(name, { connection });
    queues.push(queue);
    const waiting = await queue.getWaitingCount();
    if (name === QUEUE_NAMES.NOTIFICATIONS) assert.equal(waiting, 510);
    const metrics = { waiting, waits: [], processing: [], retries: 0 };
    report.queues[name] = metrics;
    const worker = new Worker(name, async job => {
      assert.equal(job.name, type);
      if (job.attemptsMade === 0) {
        metrics.waits.push(Date.now() - job.timestamp);
        // Fail the first five evaluations once, before invoking production code.
        if (name === QUEUE_NAMES.NOTIFICATIONS && injected < 5) {
          injected++;
          throw Error("Synthetic transient failure");
        }
      }
      const start = performance.now();
      const result = await processor(job);
      metrics.processing.push(performance.now() - start);
      return result;
    }, { connection, concurrency: 3, autorun: false });
    worker.on("completed", job => {
      completed.push(job.id);
      if (job.attemptsMade > 1) metrics.retries++;
    });
    workers.push(worker);
  }
  const total = Object.values(report.queues).reduce((n,m) => n + m.waiting, 0);
  const start = performance.now();
  const running = workers.map(worker => worker.run());
  while (completed.length < total) {
    assert.ok(performance.now() - start < 120000, "Queue drain timed out");
    await sleep(20);
  }
  const elapsed = performance.now() - start;
  report.elapsedMs = round(elapsed);
  report.jobsPerSecond = round(total * 1000 / elapsed);
  report.writesPerSecond = round(510 * 1000 / elapsed);
  report.injected = injected;
  await Promise.all(workers.map(worker => worker.close()));
  await Promise.all(running);
  for (const q of queues) {
    const m = report.queues[q.name];
    m.backlog = await q.getJobCounts("waiting","active","delayed","failed");
    assert.ok(Object.values(m.backlog).every(n => n === 0));
    assert.equal(m.processing.length, m.waiting);
    m.waits = stats(m.waits);
    m.processing = stats(m.processing);
  }
  report.notifications = await db.collection("notifications").countDocuments();
  report.duplicateKeys = await db.collection("notifications").aggregate([
    { $group: { _id: "$dedupeKey", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } },
  ]).toArray().then(rows => rows.length);
  assert.equal(report.duplicateKeys, 0);
  for (const name of ["workoutlogs","meallogs"]) {
    assert.equal(await db.collection(name).countDocuments(), 25255);
    assert.equal(await db.collection(name).countDocuments({ activityEvent: { $exists: true } }), 0);
  }
  writeFileSync("coverage/queues.json", JSON.stringify(report, null, 2));
} finally {
  await Promise.all([...workers,...queues].map(q => q.close()));
  await closeQueueConnections();
  await closeRedisConnection();
  await mongoose.disconnect();
}
