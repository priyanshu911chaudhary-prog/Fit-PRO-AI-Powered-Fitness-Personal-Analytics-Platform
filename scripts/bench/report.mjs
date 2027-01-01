import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const read = (name) =>
  JSON.parse(readFileSync("coverage/" + name + ".json", "utf8"));
const runs = [1, 2, 3].map((i) => read("api" + i));
const coach = read("coach"),
  frontend = read("frontend");
const { commit, counts, image, date } = runs[0];
const folder = "coverage/report/";
mkdirSync(folder, { recursive: true });
const write = (name, content) => writeFileSync(folder + name, content + "\n");
const median = (a) => a.toSorted((a, b) => a - b)[Math.floor(a.length / 2)];
const pct = (a, p) => a.toSorted((a, b) => a - b)[Math.ceil(a.length * p) - 1];
for (const r of [...runs, coach, ...frontend]) assert.equal(r.commit, commit);
assert.equal(new Set(runs.map((r) => r.started)).size, 3);
const data = [];
for (const [i, r] of runs.entries()) {
  assert.deepEqual(r.counts, counts);
  assert.equal(r.date, date);
  assert.equal(r.image, image);
  assert.equal(r.health.status, "healthy");
  assert.deepEqual(
    r.rows.map((s) => [s.trial, s.name, s.vu, s.n]),
    runs[0].rows.map((s) => [s.trial, s.name, s.vu, s.n]),
  );
  for (const row of r.rows) {
    const { status, ...metrics } = row;
    data.push({
      run: i + 1,
      ...metrics,
      status: Object.entries(status)
        .map(([k, v]) => k + "=" + v)
        .join(" "),
    });
  }
}
const csv = [
  Object.keys(data[0]).join(","),
  ...data.map((r) => Object.values(r).join(",")),
];
write("requests.csv", csv.join("\n"));
write(
  "environment.json",
  JSON.stringify(
    runs.map((r) => ({ ...r, rows: undefined })),
    null,
    2,
  ),
);
write("frontend.json", JSON.stringify(frontend, null, 2));
write("coach.json", JSON.stringify(coach, null, 2));

const rows = [
  "# Local API measurements",
  "",
  "Application commit " +
    commit +
    ". Each row reports medians of batch statistics. P95 range spans all batches. Times are milliseconds. See [protocol](../baseline.md) and [batch results](requests.csv).",
  "",
  "| Scenario | Clients | Requests | P50 | P95 | P95 range | P99 | Requests/s | Errors |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
];
for (const group of Object.values(Object.groupBy(data, (x) => x.name + x.vu))) {
  const m = (k) => median(group.map((x) => x[k]));
  const sum = (k) => group.reduce((s, x) => s + x[k], 0);
  const p = group.map((x) => x.p95);
  rows.push(
    "| " +
      [
        group[0].name,
        group[0].vu,
        sum("n"),
        m("p50"),
        m("p95"),
        Math.min(...p) + "–" + Math.max(...p),
        m("p99"),
        m("rps"),
        sum("errors"),
      ].join(" | ") +
      " |",
  );
}
write("api.md", rows.join("\n"));
console.log(
  "Requests",
  data.reduce((s, x) => s + x.n, 0),
  "errors",
  data.reduce((s, x) => s + x.errors, 0),
);
for (const r of runs)
  console.log(
    r.readyMs,
    r.warmupMs,
    r.cache,
    r.streak.executionTimeMillis,
    r.rows.reduce((s, x) => s + x.elapsed, 0),
  );
const queries = runs.flatMap((r) => r.queryMs);
console.log(
  "Query ms",
  [0.5, 0.95, 0.99].map((p) => pct(queries, p)),
);
const cases = coach.rows.filter((r) => r.trial === 1);
const ranks = cases.map((r) => r.keys.indexOf(r.relevant) + 1);
console.log(
  "Lexical hits",
  ranks.filter(Boolean).length,
  "MRR",
  ranks.reduce((a, n) => a + (n ? 1 / n : 0), 0) / cases.length,
  "tool matches",
  cases.filter((r) => r.selected === r.expected).length,
);
for (const key of ["retrievalMs", "firstMs", "elapsedMs"])
  console.log(
    key,
    [0.5, 0.95].map((p) =>
      pct(
        coach.rows.map((r) => r[key]),
        p,
      ),
    ),
  );
