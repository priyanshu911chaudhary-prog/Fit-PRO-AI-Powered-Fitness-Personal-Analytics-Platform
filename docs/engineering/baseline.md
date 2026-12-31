# Phase 0 · Fit-PRO baseline

**Application under test** [40110cb](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/commit/40110cba7f98080fb5024ea6f4f5275996cdf566) on 31 December 2026. These are local synthetic measurements. There is no optimized comparison yet. See the [audit](audit.md), [roadmap and handoff](roadmap.md) and [reproduction steps](../../scripts/bench/README.md).

The original checkout was clean on main. The origin SSH URL was `git@github.com:priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform.git`. SSH authentication failed. A non-pruning HTTPS fetch of main, ls-remote, FETCH_HEAD and the public GitHub API agreed on `40110cba7f98080fb5024ea6f4f5275996cdf566`. Development used `enhancement/production-engineering`. No experimental checkout or ref was changed.

## Quality gates

| Check | Evidence |
|---|---|
| Lockfile installation | Original npm ci installed 843 packages on Windows. Adding @vitest/coverage-v8 5.0.5 preserved all existing locked versions. Clean npm ci then installed 851 packages. |
| Lint and type checking | npm run lint and tsc --noEmit both exited 0. The existing lint config excludes scripts and tests. |
| Vitest | 200 unit, 6 component, 76 API and 58 integration assertions reported as passed tests by the JSON reporter. 340 passed, 0 failed, 0 skipped. |
| Playwright | 35 passed, 0 failed, 0 skipped in 1.9 minutes. Single Chromium worker against next dev. Includes 320-pixel width checks, account restoration, invalid OAuth state, cross-user isolation, weekly progress and coach replay with mock AI. |
| Total | 375 existing tests executed and passed. The separate offline benchmark test passed and is excluded from this count. |
| V8 coverage across src | Statements 41.80% (2,485/5,944), branches 30.13% (1,310/4,347), functions 30.87% (343/1,111), lines 42.24% (2,388/5,653). No browser coverage merged. |
| Production build | Clean Next webpack build generated 59/59 static pages. Worker and catalog bootstrap built. |
| Docker | Original Dockerfile built image fitpro:p0-40110cb, manifest list sha256:fef1b6378845924509e6a20c3edabf623742d4f5dffbe5477cb7f2cc345b51d9. All three fresh stacks returned healthy with MongoDB and Redis connected. |
| Dependency audit | Open findings. Original and updated full lockfiles each returned 25 affected package entries (2 critical, 11 high, 12 moderate). The critical entries were cross-spawn and vite. Updated omit-dev returned 14 (0 critical, 8 high, 6 moderate). These are registry classifications. Application reachability was not assessed. |

The first Windows build overlapped a temporary unlocked provider install and lost Lucide imports. A clean npm ci alone still produced barrel export warnings and failed prerendering. Moving the generated .next directory aside and rebuilding resolved both. Exploratory tests and a smoke workload during that install are excluded. Coverage denominators depend on Vitest instrumentation. The test results do not establish concurrency safety or production reliability.

## HTTP and MongoDB

Three independent starts, each with a fresh database, cache and application. **12,285 measured HTTP calls, zero failed checks**. Each run includes three rounds of sequential 10, 25 and 50-client batches. Each client waits for its response before issuing another request. Each batch uses distinct users with identical history counts. All rounds run in the same order. Writes grow the database and pending queue within a run. No worker drained jobs. This measures acceptance latency with the web process alone. It cannot establish delivery or steady-state capacity.

| Median batch P95 (ms) | 10 clients | 25 clients | 50 clients |
|---|---:|---:|---:|
| Dashboard first read | 164.80 | 339.77 | 659.36 |
| Dashboard repeated | 32.04 | 62.72 | 141.40 |
| Workout history | 46.12 | 108.06 | 236.16 |
| Exercise catalog | 21.89 | 55.66 | 164.86 |
| Leaderboard | 56.11 | 172.73 | 275.14 |
| Workout write | 102.61 | 218.70 | 433.37 |
| Meal write | 108.80 | 228.31 | 406.77 |

[All percentiles, rates and ranges](report/api.md) · [225 individual batches including decoded response bytes and status counts](report/requests.csv) · [Environment, health, query timings and winning plans](report/environment.json)

- Dashboard logs recorded 3,825 hits and 765 misses, giving 83.33%. The workload explicitly makes five repeats after one cold read. The ratio is a property of this access pattern. Warm P95 at 50 clients varied from 110.10 to 183.07 ms. The cold and warm difference is not a new performance gain.
- The indexed user lookup for the streak projection examined 25 keys and fetched all 25 matching documents in each explain, taking 1, 0 and 0 ms at server resolution. Across 300 serial Mongoose reads including loopback transport and hydration, P50/P95/P99 were 2.10/2.82/3.50 ms. These isolated queries do not explain the entire endpoint latency.
- Measured batch time totaled 24.58, 22.99 and 23.34 seconds per run. Four unmeasured primer calls took 501, 483 and 383 ms. Health polling began after Compose returned and Node imports completed. It took 382, 415 and 402 ms to observe healthy. This is a readiness observation, not full container startup time.
- Windows host, Ryzen 7 7840HS, 16 logical processors, 16,309,932,032 bytes RAM. Docker Desktop Linux engine 29.7.2 shared 16 logical CPUs and 7.35 GiB, no per-service caps. Host Node 24.14.0, npm 11.14.1, container Node 24.24.0, Next 16.4.6, standalone MongoDB 7.0.45 on tmpfs and Redis 7.4.11. Load generator and containers share the machine. A post-run Docker sample showed 494.5 MiB web, 496.7 MiB Mongo and 9.605 MiB Redis. Sustained CPU and peak memory unavailable because sampling was not synchronized with timed batches.
- Future comparisons should match image dependencies, anchor day relative to the competition week, host load, seeding, logging, trial order and concurrency. Tail estimates from small batches are noisy. The client checks response shape, status and selected identity fields. It does not verify every calculation or side effect.

## Offline coach

[Cases and timings](report/coach.json) cover 20 unique development questions with one labeled relevant document each, repeated three times for timing. These are not an independent held-out evaluation. No Gemini, embedding or Atlas calls were made.

| Metric | Result | Interpretation |
|---|---:|---|
| Lexical Recall@2 | 14/20 = 70% | 13 first, one second, six absent |
| Mean reciprocal rank at 2 | 0.675 | (13 + 0.5) / 20 |
| Fallback tool exact match | 19/20 = 95% | Mock selector returns no calls. Includes queries expecting no tool. “What did I eat yesterday?” missed recent_meals. |
| Provider invocation count | 120 mocked | 60 selectors and 60 answer streams through the graph. Real calls 0. |
| Lexical lookup P50 / P95 | 0.009 / 0.033 ms | In-process keyword lookup only |
| First nonblank chunk P50 / P95 | 1.85 / 5.16 ms | Mock stream from graph entry |
| Graph completion P50 / P95 | 1.86 / 5.16 ms | Excludes network, authorization and persistence |
| Workout schema | 2/4 valid, 4/4 expected decisions | Two deliberately invalid fixtures. This measures the validator only. |

Real tool selection, structured generation quality, token use, cost, groundedness, live time to first token and vector quality remain unavailable without separate approval and configuration. The current model shortcut would skip the graph, so the benchmark mocks the provider adapter directly.

## Browser lab

[Lighthouse 13.9.1 observations](report/frontend.json), simulated mobile throttling, Chrome 159 headless, three fresh runs per page. Medians below. Scripts include shared resources loaded on navigation. Resource bytes count decoded scripts and transfer bytes reflect the network. No real-user telemetry was collected.

| Signed-out URL | LCP ms | CLS | TBT ms | Performance | Accessibility | JS transfer / resource bytes |
|---|---:|---:|---:|---:|---:|---:|
| /?welcome=1 | 1,746 | 0.0048 | 124 | 99 | 100 | 294,755 / 840,221 |
| /login | 3,816 | 0.0736 | 183 | 85 | 93 | 300,143 / 852,410 |

The initial root probe redirected through refresh. Trials use the final signed-out URL directly. Login LCP ranged from 3,815 to 3,829 ms. The final login audit flagged contrast on Create account and target size on Show password. Automated scores cannot establish accessibility compliance. Protected routes have browser functional coverage but no Lighthouse scores in this baseline.

## Evidence boundaries

The reproducible harness and measured test counts support a portfolio discussion about synthetic load, query plans, cache behavior and evaluation design. No latency reduction, production traffic volume, live AI accuracy, security remediation or queue reliability improvement can be claimed from this checkpoint.
