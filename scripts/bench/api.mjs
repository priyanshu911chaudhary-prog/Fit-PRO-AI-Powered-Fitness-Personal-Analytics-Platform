import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import os from "node:os";
import mongoose from "mongoose";
import { seed, zones, mongo, anchor } from "./fixtures.mjs";
const { WorkoutLog } = require("../../src/models/workoutLog.ts");
const { signAccessToken } = require("../../src/lib/auth/jwt.ts");

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const base = "http://127.0.0.1:33109/api/";
const report = {
  commit: git("rev-parse", "HEAD"),
  image: process.env.BENCH_IMAGE,
  date: anchor.toISOString(),
  started: new Date(),
  cpu: os.cpus()[0].model,
  ram: os.totalmem(),
  node: process.version,
  rows: [],
};
if (!process.env.ACCESS_TOKEN_SECRET || process.env.MONGODB_URI !== mongo)
  throw Error("Use dedicated bench configuration");
const round = (x) => Number(x.toFixed(2));
const { getCompetitionWeek } = require("../../src/lib/leaderboard/calendar.ts");
if (getCompetitionWeek(anchor).weekStart !== getCompetitionWeek().weekStart)
  throw Error("BENCH_DATE must be in the current competition week");
const start = performance.now();
let health;
for (let i = 0; i < 90; i++) {
  health = await fetch(base + "health", {
    redirect: "error",
    signal: AbortSignal.timeout(2000),
  })
    .then((r) => r.json())
    .catch(() => null);
  if (health?.status === "healthy") break;
  await sleep(500);
}
if (health?.status !== "healthy") throw Error("Benchmark services unhealthy");
report.readyMs = round(performance.now() - start);
report.health = health;

async function sample(path, i, token, body) {
  const begin = performance.now();
  try {
    const response = await fetch(base + path, {
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: {
        "content-type": "application/json",
        "x-timezone": zones[i % 4],
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
    });
    const bytes = await response.arrayBuffer();
    const ms = performance.now() - begin;
    const { success, data } = JSON.parse(Buffer.from(bytes));
    const valid = path.startsWith("auth/")
      ? data?.user?.email === "bench" + i + "@example.invalid"
      : path === "dashboard/stats"
        ? Number.isInteger(data?.streak)
        : path === "exercises"
          ? data?.exercises?.length > 0
          : path === "leaderboard"
            ? data?.entries?.length > 0
            : body
              ? Boolean(data?._id)
              : data?.logs?.length === 10;
    return {
      ms,
      bytes: bytes.byteLength,
      status: response.status,
      ok: response.ok && success === true && valid,
    };
  } catch {
    return {
      ms: performance.now() - begin,
      bytes: 0,
      status: "exception",
      ok: false,
    };
  }
}

async function run() {
  await mongoose.connect(mongo);
  const { users, workout, meal, password, counts } = await seed();
  report.counts = counts;
  const user = users[0]._id;
  const plan = await WorkoutLog.find({ user })
    .select("date createdAt")
    .explain("executionStats");
  const {
    executionTimeMillis,
    totalDocsExamined,
    totalKeysExamined,
    nReturned,
  } = plan.executionStats;
  report.streak = {
    executionTimeMillis,
    totalDocsExamined,
    totalKeysExamined,
    nReturned,
    plan: plan.queryPlanner.winningPlan,
  };
  const dbTimes = [];
  for (let i = 0; i < 100; i++) {
    const begin = performance.now();
    await WorkoutLog.find({ user: users[i]._id }).select("date createdAt");
    dbTimes.push(round(performance.now() - begin));
  }
  report.queryMs = dbTimes;
  const tokens = await Promise.all(
    users.map((u) =>
      signAccessToken({
        userId: String(u._id),
        email: u.email,
        hasProfile: true,
      }),
    ),
  );
  const warmStart = performance.now();
  for (const path of [
    "auth/me",
    "workout?limit=10",
    "exercises",
    "leaderboard",
  ]) {
    if (!(await sample(path, 999, tokens[999])).ok)
      throw Error("Warm-up failed: " + path);
  }
  report.warmupMs = round(performance.now() - warmStart);
  let offset = 0;
  for (let trial = 1; trial <= 3; trial++) {
    for (const vu of [10, 25, 50]) {
      async function batch(name, path, cycles, body, width = vu) {
        const begin = performance.now();
        const samples = (
          await Promise.all(
            Array.from({ length: width }, async (_, k) => {
              const i = offset + k,
                result = [];
              for (let j = 0; j < cycles; j++) {
                result.push(
                  await sample(
                    path,
                    i,
                    name === "login" ? null : tokens[i],
                    name === "login"
                      ? { email: users[i].email, password }
                      : body,
                  ),
                );
              }
              return result;
            }),
          )
        ).flat();
        const elapsed = performance.now() - begin;
        const n = samples.length;
        const times = samples.map((s) => s.ms).sort((a, b) => a - b);
        const [p50, p95, p99] = [0.5, 0.95, 0.99].map((p) =>
          round(times[Math.ceil(p * n) - 1]),
        );
        report.rows.push({
          trial,
          vu: width,
          name,
          n,
          elapsed: round(elapsed),
          p50,
          p95,
          p99,
          rps: round((n * 1000) / elapsed),
          errors: samples.filter((s) => !s.ok).length,
          status: Object.fromEntries(
            Object.entries(Object.groupBy(samples, (s) => s.status)).map(
              ([k, v]) => [k, v.length],
            ),
          ),
          meanBytes: round(samples.reduce((a, s) => a + s.bytes, 0) / n),
        });
      }
      if (vu === 10) await batch("login", "auth/login", 5, null, 1);
      await batch("me", "auth/me", 2);
      await batch("cold", "dashboard/stats", 1);
      await batch("warm", "dashboard/stats", 5);
      await batch("history", "workout?limit=10", 2);
      await batch("catalog", "exercises", 2);
      await batch("ranking", "leaderboard", 2);
      await batch("workout", "workout", 1, workout);
      await batch("meal", "meal", 1, meal);
      offset += vu;
    }
  }
  writeFileSync("coverage/api.json", JSON.stringify(report, null, 2));
  if (report.rows.some((r) => r.errors)) process.exitCode = 1;
}
try {
  await run();
} finally {
  await mongoose.disconnect();
}
