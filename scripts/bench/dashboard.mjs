import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { Redis } from "ioredis";
import { anchor, cache, mongo } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
const { signAccessToken } = require("../../src/lib/auth/jwt.ts");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
assert.equal(process.env.MONGODB_URI, mongo);
assert.equal(process.env.REDIS_URL, cache);
assert.equal(anchor.toISOString().slice(0, 10), new Date().toISOString().slice(0, 10));
const report = {
  head: git("rev-parse", "HEAD"),
  source: git("write-tree", "--prefix=src/"),
  image: process.env.BENCH_IMAGE,
  started: new Date(),
  trials: [],
  plans: {},
};
const redis = new Redis(cache);
await mongoose.connect(mongo);
const db = mongoose.connection.db;
const logs = db.collection("workoutlogs");
const round = n => +n.toFixed(2);
try {
  const users = await db.collection("users").find({
    email: { $in: [912, 936, 960, 984].map(i => "bench" + i + "@example.invalid") },
  }).sort({ _id: 1 }).toArray();
  assert.equal(users.length, 4);
  const tokens = await Promise.all(users.map(u =>
    signAccessToken({ userId: String(u._id), email: u.email, hasProfile: true })));

  async function sample(i) {
    // Invalidate only this synthetic user's entry before each timed request.
    await redis.incrby("cache:v:dashboard:" + users[i]._id, 2);
    const start = performance.now();
    const res = await fetch("http://127.0.0.1:33109/api/dashboard/stats", {
      headers: { authorization: "Bearer " + tokens[i], "x-timezone": "UTC" },
      redirect: "error", signal: AbortSignal.timeout(30000),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    const ms = performance.now() - start;
    assert.equal(res.status, 200);
    const { data } = JSON.parse(bytes);
    assert.equal(data.streak, 2);
    assert.equal(data.recentWorkouts.length, 3);
    assert.equal(data.weightHistory.length, 25);
    return { ms, bytes: bytes.length, hash: createHash("sha256").update(bytes).digest("hex") };
  }

  // Capture a single real request outside timed batches. Explain its exact
  // find commands, including the non-streak reads, on the disposable DB.
  async function plans() {
    assert.equal((await db.command({ profile: -1 })).was, 0);
    const since = (await db.command({ hello: 1 })).localTime;
    await db.command({ profile: 2 });
    try {
      await sample(0);
    } finally {
      await db.command({ profile: 0 });
    }
    const reads = await db.collection("system.profile").find({
      ts: { $gte: since }, "command.find": { $exists: true },
    }).toArray();
    assert.ok(reads.length >= 7);
    const result = [];
    for (const { command } of reads) {
      const query = Object.fromEntries(["find", "filter", "projection", "limit", "sort", "hint"]
        .filter(key => command[key] !== undefined).map(key => [key, command[key]]));
      const { executionStats: stats, queryPlanner } = await db.command({
        explain: query, verbosity: "executionStats",
      });
      const { totalDocsExamined, totalKeysExamined, executionTimeMillis, nReturned } = stats;
      result.push({ query, totalDocsExamined, totalKeysExamined, executionTimeMillis,
        nReturned, plan: queryPlanner.winningPlan });
    }
    return result;
  }

  for (const size of [25, 5025]) {
    if (size > 25) {
      for (const [i, u] of users.entries()) {
        const base = await logs.findOne({ user: u._id });
        await logs.insertMany(Array.from({ length: 5000 }, (_, j) => {
          const date = new Date(+anchor - (600 + j) * 86400000);
          return { ...base, _id: new mongoose.Types.ObjectId((500000 + i * 5000 + j).toString(16).padStart(24, "0")),
            date: date.toISOString().slice(0, 10), createdAt: date, updatedAt: date };
        }));
      }
    }
    for (const u of users) assert.equal(await logs.countDocuments({ user: u._id }), size);
    const warm = await Promise.all(users.map((_, i) => sample(i)));
    report.plans[size] = [];
    for (let trial = 1; trial <= 3; trial++) {
      report.plans[size].push(await plans());
      const times = [];
      let bytes = 0;
      const start = performance.now();
      await Promise.all(users.map(async (_, i) => {
        do {
          const row = await sample(i);
          assert.equal(row.hash, warm[i].hash);
          times.push(row.ms);
          bytes += row.bytes;
        } while (performance.now() - start < 5000);
      }));
      const elapsed = performance.now() - start;
      times.sort((a, b) => a - b);
      const pct = p => round(times[Math.ceil(p * times.length) - 1]);
      report.trials.push({ size, trial, n: times.length, elapsed: round(elapsed),
        p50: pct(.5), p95: pct(.95), p99: pct(.99), rps: round(1000 * times.length / elapsed),
        meanBytes: round(bytes / times.length), hashes: warm.map(w => w.hash) });
    }
  }
  writeFileSync("coverage/dashboard.json", JSON.stringify(report, null, 2));
} finally {
  redis.disconnect();
  await mongoose.disconnect();
}
