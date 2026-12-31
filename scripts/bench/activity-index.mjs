// Standalone MongoDB control for the incremental cost of the sparse due index.
// Use only the disposable test service from README.md. No application collections.
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import mongoose from "mongoose";
import assert from "node:assert/strict";

const uri = "mongodb://127.0.0.1:37109/fit-index-test";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const report = { head: git("rev-parse", "HEAD"), source: git("write-tree", "--prefix=src/"), trials: [] };
const round = n => +n.toFixed(2);
const stamp = new Date("2026-12-31T00:00:00Z");
const rows = Array.from({ length: 1000 }, (_, i) => ({
  _id: new mongoose.Types.ObjectId(i.toString(16).padStart(24, "0")),
  user: i % 100, date: stamp, amountMl: 250,
  activityEvent: { date: "2026-12-31", weekStart: "2026-12-28", due: stamp, attempts: 0, scorePending: true },
}));

await mongoose.connect(uri);
try {
  for (let trial = 0; trial <= 6; trial++) {
    for (const indexed of trial % 2 ? [true, false] : [false, true]) {
      const col = await mongoose.connection.db.createCollection("probe_" + randomUUID());
      try {
        await col.createIndex({ user: 1, date: -1 });
        await col.createIndex({ user: 1 });
        await col.createIndex({ date: 1 });
        if (indexed) await col.createIndex({ "activityEvent.due": 1 }, { sparse: true });
        await col.insertMany(Array.from({ length: 10000 }, (_, i) => ({
          user: i % 100, date: stamp, amountMl: 250,
        })));
        const start = performance.now();
        await col.insertMany(rows);
        const inserted = performance.now();
        const result = await col.updateMany({ _id: { $in: rows.map(r => r._id) } }, { $unset: { activityEvent: 1 } });
        const cleared = performance.now();
        assert.equal(result.modifiedCount, 1000);
        await col.updateOne({ _id: rows.at(-1)._id }, { $set: { activityEvent: rows[0].activityEvent } });
        const query = { "activityEvent.due": { $lte: stamp }, "activityEvent.failed": { $ne: true } };
        const plan = await col.find(query, { projection: { user: 1 } })
          .sort({ "activityEvent.due": 1 }).limit(25).explain("executionStats");
        const { totalDocsExamined, totalKeysExamined, nReturned } = plan.executionStats;
        assert.equal(nReturned, 1);
        if (trial) report.trials.push({ trial, indexed, insertMs: round(inserted - start),
          clearMs: round(cleared - inserted), totalDocsExamined, totalKeysExamined });
      } finally {
        await col.drop();
      }
    }
  }
  writeFileSync("coverage/activity-index.json", JSON.stringify(report, null, 2));
} finally {
  await mongoose.disconnect();
}
