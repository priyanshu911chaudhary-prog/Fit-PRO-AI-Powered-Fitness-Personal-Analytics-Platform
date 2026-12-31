# Phase 2 — Dashboard database and API performance

On enhancement/production-engineering, [8f2c4bf](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/commit/8f2c4bf) is the baseline and [ee535fc](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/commit/ee535fc) is the measured application. [Individual trials](phase-2.csv) and [reproduction instructions](../../scripts/bench/README.md#phase-2-dashboard-experiment) accompany the results.

## Findings and changes

- D01. GET /api/dashboard/stats hydrated every workout date on cache misses. The new [streak reader](../../src/lib/workout-streak.ts) projects date and createdAt into plain objects, starts with 32 calendar days and expands into adjacent 128-day then 512-day windows while the streak continues. Duplicate days count once. A missing today starts from yesterday. Date stepping uses UTC calendar labels after resolving the user's local date. The first query also reads legacy missing, blank and non-digit-prefixed dates to preserve trimming and local createdAt fallback.
- D02. Concurrent first reads through the dashboard and GET /api/bmi produced eight initial records from twelve requests in the regression run. Both now [upsert](../../src/lib/bmi-baseline.ts) with the profile ID as the BMI collection's unique _id and scope by owner. The same test returned one persisted record and one entry per response. Ordinary measurements keep independent IDs. This is a correctness fix. The timed workload already has BMI data.
- Existing data, account sessions, JSON shapes, cache keys, TTLs and write paths stay unchanged. No index builds or backfill are required. An ordinary BMI POST racing initialization can still coexist with a baseline. The profile and manual measurement writes remain separate on standalone MongoDB. Historical duplicates were left intact.

## Measurement

Two fresh local Docker stacks on the same Windows Ryzen 7 7840HS host with 16 logical CPUs, 16 GB RAM and Node 24.14.0. See [environment](baseline.md) for Docker and database details. Baseline image fitpro:p1-deps was built from the same application and lockfile as 8f2c4bf. The candidate's staged src tree matched ee535fc at f18aacfd102495079320c3b69d6ec0216dd4df13. Each ran the same seeded 1,000-user workload with 100,000 initial journal records, then four UTC clients with a two-day streak at each history size. Each trial issued requests for five seconds plus in-flight drain, with warmed processes and a forced dashboard cache miss per request. No live providers or queue workers ran.

Medians of three trial statistics. Times in milliseconds. Each user's body hash matched across images and history sizes. Median trial mean payload was 6,060 bytes throughout. All 2,179 timed dashboard checks succeeded.

| Workouts | Snapshot | Requests | p50 | p95 (range) | p99 | Requests/s (range) |
|---:|---|---:|---:|---:|---:|---:|
| 25 | 8f2c4bf | 636 | 123.36 | 160.07 (130.94–162.59) | 169.69 | 33.41 (32.35–59.78) |
| 25 | ee535fc | 684 | 110.69 | 125.80 (118.58–128.00) | 144.27 | 36.71 (35.76–63.60) |
| 5,025 | 8f2c4bf | 412 | 129.08 | 185.89 (182.36–391.02) | 191.31 | 28.45 (22.73–30.04) |
| 5,025 | ee535fc | 447 | 114.33 | 163.48 (145.45–539.88) | 367.57 | 33.74 (16.80–36.22) |

Median p95 fell 21.41% on short and 12.06% on long histories. Throughput rose 9.88% and 18.59% respectively. **Long-history p99 rose 92.13%.** The third candidate trial fell to 16.80 requests/s with 539.88 ms p95. The first baseline trial also had a slow tail. Shared hardware, one stack per image, short trials and few tail samples limit attribution. No production latency or p99 improvement claim is supported. Repeat on dedicated resources with synchronized CPU, GC and database telemetry before setting a latency objective.

## MongoDB execution plans

One untimed request per trial, replaying all eight captured finds with executionStats. Counts are summed per request. Times are medians of summed server milliseconds. Zero is below server timing resolution.

| Workouts | Snapshot | Streak docs / keys / ms | All finds docs / keys / ms |
|---:|---|---:|---:|
| 25 | 8f2c4bf | 25 / 25 / 0 | 60 / 61 / 0 |
| 25 | ee535fc | 6 / 7 / 1 | 41 / 43 / 1 |
| 5,025 | 8f2c4bf | 5,025 / 5,025 / 5 | 5,060 / 5,061 / 5 |
| 5,025 | ee535fc | 6 / 7 / 0 | 41 / 43 / 0 |

The old IXSCAN on user_1 fetched every matching workout. The new OR combines user_1_date_1 for the user and half-open date interval [2026-11-30, 2027-01-01) with date_1 for legacy values, followed by FETCH and PROJECTION_SIMPLE. Whole-request document examinations fell 99.19% on long histories. Keys fell 99.15%. The legacy branch can examine more keys on older datasets. Very long unbroken streaks need additional round trips. No hard cap truncates the answer. No performance claim applies to legacy-heavy or uninterrupted histories.

## History and index decisions

The [history probe](../../scripts/bench/history.mjs) ran three explains per query on ee535fc with 5,025 workouts for one user. The first ten used user_1_createdAt_-1 and examined ten keys and ten documents. Skipping 4,000 examined 4,010 keys and ten documents (median 13 ms). A createdAt and _id cursor returned the same IDs but examined 1,026 keys and 1,026 documents (8 ms). The exact count still examined 5,026 keys (2 ms). The isolated exact-date lookup examined one key and one document on user_1_date_1. Grouping all dates examined 5,026 keys with zero fetched documents (6 ms) and still needed legacy handling.

The active history hooks request a day or the latest 50 items. Preserve page numbers, total counts and date semantics. The date filter uses selected local labels plus legacy timestamp bounds. General ranges use createdAt. Workout and meal daily totals still read all records for the selected day, including rows outside the page. Weekly review already bounds dates and projects fields. BMI history returns 30 rows and recent lists return three each. Revisit a tie-breaking index with measured write cost if deep traversal becomes common. No additional index, summary table or materialized view was justified here.

Both mixed HTTP workloads passed 4,095 checks each with 1,275 hits and 255 misses (83.33%). At 50 clients, median batch p95 changed from 682.83 to 573.82 ms cold and 135.95 to 112.84 ms warm. Workout write p95 rose from 350.84 to 392.92 ms and meal writes from 347.43 to 392.83 ms. Neither write path changed. These observations warrant longer controlled trials.

## Validation and rollback

Regression tests preceded application edits. The original query failed the bounded-read check. Tests cover DST in New York, legacy timestamps and padded dates, duplicate days, a 193-day streak, a gap on a window boundary, another owner's records, empty history, cache behavior and first-read races. Lint, TypeScript, web and worker builds, Docker, 200 unit, 7 component, 87 API, 72 integration and 36 Chromium checks passed. Zero failures or skips. V8 covered 46.95% statements, 34.87% branches, 33.50% functions and 47.66% lines. The separate offline coach check and nine session bursts also passed.

Rollback can restore the previous streak reader independently. Retain the shared BMI initializer to avoid reintroducing the race. A full revert needs no data conversion and reopens both prior issues. No deployment or migration ran.
