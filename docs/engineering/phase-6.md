# Phase 6 — Frontend quality and performance

Branch `enhancement/production-engineering`. Baseline ee5f96e578d38edbd4119c16fca0fcb470753750. Application bf5fdeea16422825292256adaadf8a409c2eac7f. Source tree a048b7fe3d7f825780db8fd1767f74f076da8535. See [trial data](phase-6.csv), [reproduction steps](../../scripts/bench/README.md#phase-6-frontend) and [coach API](../ai-coach.md).

## Findings and implementation

- **Auth (3e42628)**. The client search parameter boundary left a skeleton in the initial page. Login and registration now resolve the redirect on the server and share the existing client session and safe redirect logic. Interactive submission still needs hydration. Increased contrast and expanded 16 px password controls to 40 px. The responsive illustration uses a smaller desktop candidate.
- **Coach (85a1490)**. The client requested the entire history on entry. The drawer now pages 20 summaries, and the thread opens on the last 30 messages. The owner-scoped tail query computes its offset and slice in one read. Loading earlier entries preserves scroll position. Restoring a saved thread works beyond the first page. Sending omits the unused history copy. Existing unpaged clients remain supported.
- **Water (2c86201)**. Failed reads looked like empty days. Water now has a retry state, keyboard submission, inline whole-number validation and provisional totals. The hook cancels stale reads, takes a snapshot, blocks repeated writes while mounted, rolls back failures and refreshes dependent user queries. A lost write response can follow a successful server commit, so the log is checked again.
- **Charts and recovery (bf5fdee)**. Splitting the dashboard chart alone left a populated offscreen chart mounted. Mobile dashboard JS rose to 1,491,836 bytes in the intermediate run. The final version reserves chart height, defers mounting until visible and splits BMI trends out of the prefetched page. The selected readings remain available as a keyboard-accessible table if chart rendering fails. The route boundary announces a generic message and supports retry.

## Validation

Regression tests preceded implementation. Failures reproduced the missing initial form, small targets, full history on both viewports, incorrect water failure state, missing readings table, inaccessible route alert and missing tail offset. A later test reproduced offscreen rendering before the visibility change. The password test waits for the fieldset to enable before pressing Space. The existing history outage mock now also matches paged requests.

Both initial GitHub Actions runs at fba27cb passed 44 of 45 browser tests. The last water deletion could show a provisional zero alongside the previous undo toast before MongoDB acknowledged the second delete. The journey now also requires a successful DELETE response for the exact remaining log before checking the database. All prior assertions remain. The test-only correction leaves the measured source and Docker image unchanged.

| Local gate | Result |
|---|---|
| ESLint and TypeScript | Passed |
| Vitest | 219 unit, 10 component, 89 API, 94 integration passed |
| Playwright Chromium | 45 passed including mobile, desktop, rollback, retry and keyboard checks |
| Combined | 457 passed, zero failed or skipped. Six separate benchmark tests passed |
| Entire src coverage | Final rerun across src — statements 51.39%, branches 39.13%, functions 38.83%, lines 52.04% (initial line coverage 52.07%) |
| Production | Next.js 16.4.6, worker and catalog bootstrap built. Docker build and health check passed with MongoDB and Redis connected |
| Visual review | Eight before/after viewport pairs. Zero document overflow in 24 final visits. Git diff and whitespace reviewed |

At 390 and 1280 px the dashboard and water screenshots had zero pixels with a summed absolute RGB difference above 30. Coach differed by at most 0.06% and login by at most 1.01%. The mobile capture caught the header settling. A separate check verified Get started after hydration at both sizes. The comparison covers the first viewport with synthetic content, light theme and animations disabled.

## Performance

Same Windows host, Docker production builds, MongoDB 7 and Redis 7. Each cell below is a median of three trials. The CSV includes all 90 measurements. The intermediate render variant is tagged with its parent SHA and represents the initial auth, chart split and tail API working tree before paged UI, water changes and viewport deferral. The baseline and final rows identify committed application sources. No field traffic or paid provider calls.

### Simulated mobile Lighthouse 13.9.1 with headless Chrome 159

| Page and metric | Baseline | Intermediate | Final | Baseline to final |
|---|---:|---:|---:|---|
| Login LCP | 3807 ms | 915 ms | 913 ms | 76.0% lower |
| Login CLS | 0.07355 | 0.00153 | 0.00153 | 0.07202 lower |
| Login TBT | 238 ms | 64.5 ms | 23 ms | 90.3% lower |
| Login performance / accessibility | 83 / 93 | 100 / 100 | 100 / 100 | +17 / +7 points |
| Welcome LCP | 1744 ms | 1745 ms | 1740 ms | 4 ms lower |
| Welcome CLS | 0 | 0.00481 | 0.00481 | 0.00481 higher |
| Welcome TBT | 112 ms | 52.5 ms | 28 ms | 84 ms lower |
| Welcome performance / accessibility | 99 / 100 | 100 / 100 | 100 / 100 | +1 / unchanged |
| Welcome script bytes | 840906 | 772702 | 772768 | 8.1% lower |

Login LCP ranged from 3797–3819 ms before and 913–916 ms after. TBT ranged from 174–243 ms before and 21.5–107.5 ms after. Welcome LCP ranged from 1736–2475 ms after. Small differences are sensitive to scheduling. Automated accessibility scores only cover the audited pages and checks.

### Playwright cold browser contexts

Decoded script bytes observed through network idle include shared bundles and prefetch. The authenticated pages share much of that work. Visiting BMI or scrolling to the chart can fetch deferred code later.

| Route or metric | Baseline | Intermediate | Final | Change |
|---|---:|---:|---:|---|
| Login JS at both widths | 853095 | 850321 | 850549 | −0.3% |
| Dashboard JS at 390 | 1446733 | 1491836 | 1082504 | −25.2% |
| Coach and water JS each at 390 | 1446733 | 1078942 | 1082504 | −25.2% |
| Dashboard JS at 1280 | 1588266 | 1596016 | 1223189 | −23.0% |
| Coach and water JS each at 1280 | 1588266 | 1592881 | 1223189 | −23.0% |
| Desktop login image bytes | 63116 | 35056 | 35056 | −44.5% |
| Coach initial history bytes | 72189 | 72189 | 20428 | −71.7% |
| Initial chat bubbles | 120 | 120 | 30 | −75% |
| Mobile water feedback | 481 ms | 504 ms | 75 ms | −84.4% |
| Desktop water feedback | 477 ms | 494 ms | 69 ms | −85.4% |

The fixture used 60 threads of 120 messages. Water feedback ranged from 469–511 ms before and 58–76 ms after across both widths under a simulated 400 ms write delay. This measures provisional UI feedback. Server persistence time was not optimized.

**Trade-offs**. In unthrottled Chromium, median time to the first selected element increased on mobile for login (151→226 ms), dashboard (342→346 ms), coach (252→325 ms) and water (178→297 ms). Desktop medians also rose (158→241, 333→357, 239→311 and 173→300 ms respectively). Login now uses request-time rendering. Water waits for actual data before enabling changes. Navigation timings include local host and browser overhead. These runs do not establish a general navigation speedup.

## Risks and rollback

Summary offset pagination can shift under concurrent edits. Refresh to recover the current order. Provisional water changes are scoped to a mounted view. A second tab or a retry after an ambiguous disconnect can still duplicate a write. Offline drafts remain deferred pending secure storage, idempotency and conflict handling. No new persistent browser store or schema migration. Roll back the web image as a unit so the paged client always has a compatible API. No merge or deployment.

Resume evidence supports React and Next.js code splitting, accessible forms and charts, optimistic rollback, MongoDB pagination and browser measurement. The 25.2% mobile JS reduction and 71.7% initial history reduction apply to the measured routes and synthetic fixture.
