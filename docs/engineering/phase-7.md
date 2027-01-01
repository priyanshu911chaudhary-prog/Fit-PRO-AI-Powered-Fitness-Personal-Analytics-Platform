# Phase 7 — Operations and reliability

Branch `enhancement/production-engineering`. Baseline b7fcca13662e5d1baa5fa2b710cdfa6a2c74de8a. Measured application 519c83ba6b3f272a47ce99530d707916e1e8ea10. Source tree 88a8da7161b01a0980d098f8477f09681b0d3bcf. [Trials](phase-7.csv) · [Reproduction](../../scripts/bench/README.md#phase-7-operations) · [Runbook](../operations.md).

## Findings and decisions

Before runtime edits, new regressions exposed the missing probe routes, missing worker pulse and stream usage, recipient content in mock email logs and a returned 503 logged as a successful completion. The original health route reported healthy through six paused-service checks. The legacy summary remains compatible.

- db439c6 carries a generated request ID into nested logs, normalizes dynamic routes and records outcomes for returned and thrown errors. Pino retains selected scalar metadata. Email messages omit recipients and subjects. API, cache, dashboard read batch and coach stream events expose timing or outcomes without logging inputs. Real token totals remain unverified.
- 39784b0 adds a fleet heartbeat with a 35-second TTL to the existing protected queue and outbox view. A worker stops renewing when draining. Other replicas retain their pulse.
- edade05 separates process liveness from bounded active readiness, directs Compose and Render probes to readiness and adds local pause and restore drills. Redis loss degrades the service. Database loss fails readiness.
- 519c83b pins the Node image digest and adds the critical production audit and a separate offline benchmark step using a test database and Redis DB 9. Existing lint, types, Vitest, build and Playwright gates remain. No paid infrastructure, provider switch, external collector or deployment change was executed.

## Matched Docker experiments

Windows, Node 24, MongoDB 7 and Redis 7 on the same machine. The baseline used the Phase 6 production image with the same application as b7fcca1. Three trials per image with five warmups and 50 sequential loopback measurements per endpoint per trial, 300 timed healthy requests per image. Figures are medians of trial statistics. Baseline used the legacy handler in both slots. The second slot measures the cost of a process check. All normal requests succeeded.

| Metric | Baseline | Final | Interpretation |
|---|---:|---:|---|
| Readiness p50 | 4.53 ms | 6.49 ms | Active service round trips add work |
| Readiness p95 | 7.24 ms | 9.94 ms | +2.70 ms. Trial ranges 7.15–7.48 and 6.04–10.00 ms |
| Liveness p95 | 6.23 ms | 5.94 ms | Ranges 4.92–6.80 and 4.99–6.82 ms overlap |
| Paused database identified | 0/3 | 3/3 | HTTP 503 |
| Paused Redis identified | 0/3 | 3/3 | HTTP 200 degraded |
| Simultaneous live checks returning 200 | 6/6 | 6/6 | Final range 4.80–14.47 ms |
| Healthy after unpause | 6/6 | 6/6 | Follow-up after 350 ms. Baseline also reported healthy during the fault |

Each pause was a separate trial with both endpoints read together. Failure responses took 1,204–1,213 ms including local HTTP overhead. The process can remain live while a driver completes a timed-out operation. Twelve concurrent unit-test calls shared one ping per dependency. This test establishes coalescing within one process only.

Both worker images ran as nextjs and exited 0 after SIGTERM. One local docker stop took 477 ms before and 615 ms after including CLI overhead. This is a lifecycle check, not evidence of a speed change. In a disposable Compose stack, run the app image with `node dist/worker.cjs`, check `TTL fitpro:worker:heartbeat` after 13 seconds, stop with a 15-second grace period and repeat after 36 seconds. The initial TTL changed from absent to 34 s. The new key expired as expected. Production image UID was 1001.

One network-isolated mongodump and mongorestore rehearsal verified all 100 generated rows and the unique compound index in a second namespace. Restore and verification took 1,838 ms. The sample excludes backup time, transfer, real users and live recovery.

## Validation and remaining risks

| Gate | Local result |
|---|---|
| ESLint, TypeScript, whitespace and workflow YAML checks | Passed |
| Unit, component, API and integration | 226 + 10 + 89 + 94 = 419 passed |
| Browser | 45 passed in Chromium |
| Total | 464 passed, 0 failed, 0 skipped. Six separate benchmark tests passed |
| V8 coverage across src | Statements 51.77%, branches 39.57%, functions 39.53%, lines 52.46% |
| Production and Docker | Web, catalog bootstrap, worker and non-root Docker builds passed |
| npm production audit | Critical threshold passed. [Seven high and four moderate entries remain](dependencies.md) |

Inspect deployment-specific timing before rollout. More info logs may increase volume. The application logger cannot sanitize unrelated sinks. Heartbeats indicate recent fleet activity, not progress. Validate provider delivery, retained backups, restore objectives and alert routing separately. Follow [rollback steps](../operations.md) before reverting the probe path. The live demo returned HTTP 429 during link verification. Repository and CI badge URLs returned 200. No production write, merge, secret change or paid API test was performed.
