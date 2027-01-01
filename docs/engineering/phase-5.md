# Phase 5 — Weekly coach

Branch `enhancement/production-engineering`. Baseline 5a3aa2dc79f98966f0a960f4f026608ade4ea898. Redis fix 2980070e1291b9c22764c55a5e0a2e8f36ab477f. Application 9c62727944ac2d8f7a13def8544b16f543b14f98. The measured source tree was 4fe10e8e7faedcbece0b219ec175e52451f62196. See [workflow and API](../ai-coach.md#weekly-coach), [reproduction steps](../../scripts/bench/README.md#phase-5-weekly-coach) and [trials](phase-5.csv).

## Scope and decisions

The prior dashboard summarized a week and offered a tip. It had no proposal state, approval record or comparison against a subsequent goal. The new card uses two completed Monday–Sunday weeks, avoiding comparisons between partial and full weeks. A scoped LangChain tool supplies journal evidence to LangGraph. A server calculation compares logging days and matches eligible workout plan days to distinct completed workouts by exercise IDs. Counts and goals come from code. Gemini can select one of three logging tactics from structured output using the evidence and a retrieved Fit-PRO reference. The local fallback handles missing credentials or invalid output.

Pending proposals have no effect on the journal. Approval or dismissal is an owner-scoped conditional MongoDB update with a recorded actor, decision and timestamp. One record per owner and target week supports retries. Only approval activates a logging goal next Monday. The dashboard calculates current progress and the preceding week's outcome from the journal on demand. No scheduled worker, external messages, automatic plan changes or leaderboard adjustments are needed.

## Regression evidence

Tests preceded implementation. The initial workflow suites failed to load the absent modules. Additional tests exposed a retry across a Monday boundary and duplicate workflow starts even with one stored record. The API now takes the target week from the review and replays a stored proposal before considering a new generation. Local requests share one pending operation. A Redis lease protects generation across workers. MongoDB remains the final uniqueness guard.

The first full run passed 408 of 409 Vitest checks. The existing concurrent chat assertion received an unexpected status. Its output did not identify the individual status. A separate regression reproduced a pre-existing readiness race in the shared Redis client. While a socket was connected and its ready check was pending, later callers tried to connect again. Sharing the original startup promise through both states fixed the reproduction. The original assertion remained unchanged.

The final suite exercises authorization, request tampering, duplicate and conflicting decisions, lease contention, expired approval, week boundaries, incomplete plan mappings, malformed provider responses, cancellation and tracking. Chromium covers proposal, reload, approval, progress, completed review and dismissal. Browser fixtures shift synthetic dates to exercise later weeks. Integration tests also advance the clock with fresh tokens.

| Final local check | Evidence |
|---|---|
| ESLint and TypeScript | Passed after regenerating stale Next.js route definitions |
| Vitest | 219 unit, 8 component, 89 API and 94 integration tests passed |
| Playwright | 38 Chromium checks passed |
| Total | 448 passed, zero failed or skipped. Six benchmark suites passed separately |
| V8 coverage | 51.62% statements, 39.13% branches, 38.70% functions, 52.16% lines |
| Production | Web, worker and catalog bootstrap built. Docker image started with MongoDB and Redis connected |
| Review | Source tree matched the measured revision and Git whitespace checks passed |

## Local performance

Windows, Node 24, Vitest 5.0.5, MongoDB 7 and Redis 7 on the same machine. No live provider, Atlas or browser latency is included. The final verification ran after a Docker restart on fresh services. Results are synthetic, subject to host load and small samples. Each snapshot has three trials. CSV trial 0 pools timings using nearest-rank percentiles. Intermediate variants identify their parent commit and named working-tree change. Only the baseline and final application are committed snapshots.

| Workload | Before | Validated | Change |
|---|---:|---:|---:|
| Existing weekly handler p50 | 10.13 ms | 6.73 ms | 33.58% lower |
| Existing weekly handler p95 | 19.25 ms | 8.41 ms | 56.33% lower |
| Two-week journal reader p50 | 11.97 ms | 5.17 ms | 56.82% lower |
| Two-week journal reader p95 | 13.17 ms | 7.19 ms | 45.37% lower |
| Four simultaneous proposal requests p50 | 27.59 ms | 21.19 ms | 23.19% lower |
| Four simultaneous proposal requests p95 | 43.68 ms | 29.47 ms | 32.55% lower |
| Workflow starts for 15 batches | 60 | 15 | 75% fewer |
| Subsequent single replay p50 | 4.31 ms | 5.40 ms | 25.30% higher |
| Subsequent single replay p95 | 6.27 ms | 8.40 ms | 34.08% higher |
| Ready waiters during socket startup | 0/150 | 150/150 | All targeted callers succeeded |

- **Journal**. Each run used 112 records per journal and 60 measured iterations after warm-up. The existing endpoint used the original baseline. The new two-week reader used a sequential two-window implementation as its comparison. Batching reduced queries from six to three. Its p95 initially rose from 13.17 to 14.71 ms. Reusing one calendar formatter brought it to 5.60 ms in the next run. Final weekly endpoint p50 ranged from 6.44 to 7.36 ms across trials.
- **Retries**. Each trial used five measured batches with new owners and empty histories after one warm-up. The initial parallel implementation already saved one record per batch. Sharing work reduced repeated computation. The first coordinated run measured 18.51 ms median batch time and 4.65 ms median replay. Final batch medians ranged from 18.49 to 23.79 ms. A single later replay was slower. At 15 samples the pooled p95 is the maximum. The benchmark measures one process. A separate test simulates another worker holding the lease.
- **Readiness**. Five waiters were deliberately issued during each of 30 connection startups. Initial p95 grew from 5.01 to 8.91 ms when callers waited for readiness. Final p95 was 4.22 ms. The reliability check does not estimate real-world failure frequency. See [Redis test conditions](queues.md#redis-client-readiness).

## Risks, rollback and resume evidence

Exercise matching is a proxy for adherence. It cannot reconstruct prior activation dates or verify reps and sets. A logging goal measures recorded days. Outcomes change with backdated edits. A decision is final for that week. A provider request interrupted across processes can incur usage even when only one proposal persists. No paid inference, live model quality, cost, real user adherence or production scale was measured.

Before rollout, verify the owner/week index, Redis access, timezone behavior and provider configuration. Roll back the web image and keep the additive weeklygoals collection for audit. Existing journals need no migration. No merge or deployment occurred.

Verified resume evidence includes building an approval-based LangGraph workflow and reducing workflow starts by 75% across 15 local four-request batches. The weekly handler p95 reduction applies to the stated 60-sample synthetic workload. Do not infer improved fitness outcomes or provider savings.
