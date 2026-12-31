# Phase 3 — Redis and BullMQ reliability

Branch enhancement/production-engineering. Baseline 3bcb4ae8559d8927d757ed48e074c93d7ad79812. Application 9ee84e67c4abb963a3036fa3916ae6e0d8874389. See the [operator guide](queues.md), [reproduction steps](../../scripts/bench/README.md#phase-3-queue-and-index-experiments) and [trial data](phase-3.csv).

## Changelog and failure evidence

Regression tests preceded runtime changes. Five initial failures confirmed missing durable work, redundant score dispatch, silent projection failure, interrupted event recovery and a stuck cache loader. The first shutdown and replay checks also failed. A simulated database timeout after quota reservation made the original retry return null. The changes address the following cases.

| Scenario | Verified outcome |
|---|---|
| Activity insert and enqueue failure | Workout, meal and water POST use a single-document embedded outbox. A failed water enqueue retained a hidden event. A refused Redis connection returned 201 without calling the queue. Recovery retained the 350 ml log and cleared its marker. |
| Interrupted work | A due event left behind before scoring was processed from MongoDB. A child worker exited after creating an in-app notification and before acknowledging BullMQ. A new worker reclaimed the real stalled job, then received another copy. One notification remained and the marker cleared. |
| Database and provider failures | A forced notification insert failure after quota reservation succeeded on retry with one notification. The existing email timeout test recorded the attempt, left the outbox pending and propagated the error for retry. No live provider or ambiguous remote acceptance was tested. |
| Concurrent ranks | Higher stored revisions won out-of-order Redis projections. A delayed score did not resurrect a removal. A wrong-type Redis key caused a durable recovery record and a successful drain after repair. Rebuilds verify lock ownership before replacing scores and revisions. |
| Exhaustion and replay | Current admin role required for POST replay. An ordinary user was denied. A failed score record could be rearmed once. A water replay preserved ownership. Repeated shutdown calls joined a single drain. |
| Cache and throttling | Day-aware dashboard keys, configurable expiry, atomic generation increments and failed-loader cleanup. Existing per-process coalescing and Lua rate-limit expiry handling were retained. No cross-replica cache lock was added. |

The real stalled-job test uses shortened lock intervals on both workers. An early mismatch between those test intervals was corrected before establishing the failing acknowledgement check. A later isolation failure required clearing both fixture scores and their revision hash. No assertions were removed. These checks cover at-least-once delivery and selected idempotent effects. They do not establish exactly-once processing, HTTP request idempotency or atomic delivery across external services.

## Matched local workloads

Three fresh Docker stacks per snapshot on the same Windows Ryzen 7 7840HS host, Node 24.14.0 and 16 GB RAM. Same 2026-12-31 UTC fixture anchor, 1,000 synthetic accounts, 100,000 initial activity rows, 4,095 HTTP checks and 510 new activities per run. All 12,285 checks per snapshot passed. Each mixed workload uses three rounds at 10, 25 and 50 clients. The table takes the median of the three 50-client batch p95 values in each run, then the median across runs. Queue metrics are medians of three fixed-workload drains. Times are milliseconds unless marked otherwise.

| Metric | Phase 2 | Durable events | Parallel scoring experiment |
|---|---:|---:|---:|
| Dashboard hit rate | 83.33% | 83.33% | 83.33% |
| Cold dashboard p95 | 579.33 | 628.34 | 693.84 |
| Warm dashboard p95 | 144.38 | 149.97 | 154.45 |
| Workout POST p95 | 392.12 | 476.99 | 599.04 |
| Meal POST p95 | 389.50 | 504.97 | 516.87 |
| Starting evaluations / score jobs | 510 / 255 | 510 / 0 | 510 / 0 |
| End backlog including failed jobs | 0 | 0 | 0 |
| Full drain, seconds | 5.21 | 3.69 | 3.95 |
| Jobs per second | 146.85 | 138.18 | 129.11 |
| Activity writes represented per drain second | 97.90 | 138.18 | 129.11 |
| Evaluation wait p95 | 25,216 | 43,698 | 35,221 |
| Successful evaluation time p95 | 45.54 | 30.27 | 31.93 |
| Injected retries recovered | 15/15 | 15/15 | 15/15 |
| Duplicate notification keys | 0 | 0 | 0 |

Workers deliberately start after the workload, with concurrency three per queue. Wait time includes the producer phase and startup. Baseline score job p95 wait was 25,299 ms and processing was 62.94 ms. Later runs had no score jobs to time. An initial reporter error on this empty distribution was corrected. All three candidate trials were then repeated on fresh stacks. Each measured run ended with 25,255 meals and 25,255 workouts, 255 persisted notifications, no repeated notification keys and no residual activity markers. Five first attempts per run failed before the production evaluation handler. Retry success is a controlled test result.

**Trade-offs.** The durable version reduced the starting job count by 33.33% and median drain duration by 29.15%. Drain times ranged from 4.71–5.38 seconds before and 3.45–5.74 seconds after. Raw jobs/s fell 5.90% as the job mix changed. Write p95 rose 21.64% for workouts and 29.65% for meals at 50 clients. This version retains synchronous scoring and adds durable acknowledgement work. The runs occurred hours apart on shared hardware. These measurements cannot isolate each source of latency or establish production capacity.

An additional candidate ran the three weekly reads concurrently with lean projections and overlapped invalidation with scoring. Its workout p95 rose again, so the experiment was excluded from the branch. The CSV identifies this discarded variant by its base commit and exact staged source tree 294c31949e9bbd53a6529f533936b6ac2c6cf25e. The retained src tree is 2de89a06fd6dcc4726863a4a45d947e4da9548e9. The baseline image fitpro:p2 used src f18aacfd102495079320c3b69d6ec0216dd4df13. Checkouts used the corresponding local processor code with the same benchmark harness.

## Index cost

Six alternating pairs after a warm-up on the same standalone MongoDB, with 10,000 historical synthetic rows and 1,000 marked inserts per collection. For one due record, the sparse index examined one document and one key instead of scanning 11,000 documents. Median batch insert time rose from 12.98 to 14.27 ms and clearing 1,000 markers rose from 11.28 to 12.45 ms. These are isolated water-shaped fixtures. Actual write costs vary by model.

## Validation and handoff

The retained implementation passed lint, TypeScript, Docker build and startup, web and worker builds, 201 unit, 7 component, 89 API, 81 integration and 36 Chromium checks. Total 414 passed, zero failed and zero skipped. V8 coverage included 47.70% statements, 35.42% branches, 34.47% functions and 48.35% lines. The offline coach benchmark passed separately. The final source tree was verified against the measured Docker build after removing the experimental query changes.

Deploy workers before producers and verify the three sparse indexes and Redis topology. Roll back producers first, keeping compatible consumers until the markers drain. Existing hard deletes and provider delivery have separate consistency boundaries. See [operational details and rollback](queues.md). No production deployment, paid APIs or branch merge occurred. Review write latency under controlled, continuously running consumers before expanding asynchronous scoring.
