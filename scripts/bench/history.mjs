// Read-only plan comparisons after run.ps1 -Dashboard. The synthetic
// timestamps are distinct, so the existing offset result is a usable oracle.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import mongoose from "mongoose";

await mongoose.connect("mongodb://127.0.0.1:37110/fitpro-bench-test");
try {
  const db = mongoose.connection.db;
  const logs = db.collection("workoutlogs");
  const { _id: user } = await db.collection("users").findOne({ email: "bench912@example.invalid" });
  assert.equal(await logs.countDocuments({ user }), 5025);
  const page = skip => logs.find({ user }).sort({ createdAt: -1 }).skip(skip).limit(10);
  const [last] = await page(3999).toArray();
  const cursor = () => logs.find({
    user,
    $or: [
      { createdAt: { $lt: last.createdAt } },
      { createdAt: last.createdAt, _id: { $lt: last._id } },
    ],
  }).sort({ createdAt: -1, _id: -1 }).limit(10);
  const ids = rows => rows.map(r => String(r._id));
  assert.deepEqual(ids(await cursor().toArray()), ids(await page(4000).toArray()));
  const [recent] = await page(0).toArray();
  const queries = {
    first: () => page(0),
    deep: () => page(4000),
    cursor,
    day: () => logs.find({ user, date: recent.date }).sort({ createdAt: -1 }).limit(50),
    count: () => logs.aggregate([{ $match: { user } }, { $count: "n" }]),
    distinctDates: () => logs.aggregate([{ $match: { user } }, { $group: { _id: "$date" } }]),
  };
  const out = {};
  for (const [name, query] of Object.entries(queries)) {
    out[name] = [];
    for (let i = 0; i < 3; i++) {
      const result = await query().explain("executionStats");
      const plan = result.stages?.[0]?.$cursor ?? result;
      const { totalDocsExamined, totalKeysExamined, executionTimeMillis } = plan.executionStats;
      out[name].push({ totalDocsExamined, totalKeysExamined, executionTimeMillis,
        plan: plan.queryPlanner.winningPlan });
    }
  }
  writeFileSync("coverage/history.json", JSON.stringify(out, null, 2));
} finally {
  await mongoose.disconnect();
}
