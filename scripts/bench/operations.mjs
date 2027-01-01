import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const [variant, path, live] = process.argv.slice(2);
if (
  !/^[a-z0-9-]+$/.test(variant) ||
  !["/api/health", "/api/health/ready"].includes(path) ||
  !["/api/health", "/api/health/live"].includes(live)
)
  throw Error("Specify variant, readiness and liveness");
const rows = [];
async function sample(endpoint) {
  const start = performance.now();
  const response = await fetch("http://127.0.0.1:33109" + endpoint, {
    signal: AbortSignal.timeout(4500),
  });
  const body = await response.json();
  return { code: response.status, status: body.status, ms: performance.now() - start };
}
function compose(action, service) {
  execFileSync("docker", [
    "compose",
    "-p",
    "fitpro-p7lab",
    "-f",
    "scripts/bench/compose.yml",
    action,
    service,
  ]);
}
for (let trial = 1; trial <= 3; trial++) {
  for (const endpoint of [path, live]) {
    for (let i = 0; i < 5; i++) if ((await sample(endpoint)).code !== 200) throw Error("Warmup failed");
    const times = [];
    for (let i = 0; i < 50; i++) {
      const row = await sample(endpoint);
      if (row.code !== 200) throw Error("Unexpected status");
      times.push(row.ms);
    }
    times.sort((a, b) => a - b);
    rows.push({
      trial,
      endpoint,
      scenario: endpoint === path && (live !== path || rows.length % 4 === 0) ? "ready" : "live",
      p50: times[24],
      p95: times[47],
    });
  }
  for (const service of ["redis", "mongo"]) {
    compose("pause", service);
    try {
      const [health, life] = await Promise.all([sample(path), sample(live)]);
      rows.push({
        trial,
        endpoint: path,
        scenario: service,
        ...health,
        liveCode: life.code,
        liveMs: life.ms,
      });
    } finally {
      compose("unpause", service);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    if ((await sample(path)).status !== "healthy") throw Error("Recovery failed");
  }
}
console.table(rows);
writeFileSync("coverage/p7/" + variant + ".json", JSON.stringify(rows));
if (
  rows.some(
    (r) =>
      r.liveCode &&
      (r.liveCode !== 200 ||
        (r.scenario === "mongo" ? r.code !== 503 : r.status !== "degraded" || r.code !== 200)),
  )
) {
  throw Error("Dependency outage not detected or liveness failed");
}
