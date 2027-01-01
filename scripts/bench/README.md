# Reproduce the local baseline

Run from the repository root in PowerShell 7 with Node 24, Docker Compose v2 or newer, Git and Chrome. Use a clean checkout without private environment files. Use a fresh terminal with no provider credentials. Ports 3100, 37109, 16389, 37110, 16390 and 33109 must be free. The runner binds published services to loopback and uses fixed local URLs. Never substitute a live URL. Keep the original reports before rerunning because coverage files are overwritten.

## Quality and offline coach

The first two containers are disposable test services for suites that remove records. Wait for both pings to succeed. Use the same terminal for the following blocks. If a container name already exists, stop and use a clean environment.

```powershell
npm ci
docker run --rm -d --name fitp0-db -p 127.0.0.1:37109:27017 mongo:7
docker run --rm -d --name fitp0-cache -p 127.0.0.1:16389:6379 redis:7-alpine
docker exec fitp0-db mongosh --quiet --eval 'db.adminCommand({ping:1})'
docker exec fitp0-cache redis-cli ping
$env:MONGODB_URI_TEST='mongodb://127.0.0.1:37109/fitp0-test'
$env:MONGODB_URI=$env:MONGODB_URI_TEST
$env:REDIS_URL='redis://127.0.0.1:16389'
$env:ACCESS_TOKEN_SECRET=[guid]::NewGuid().ToString()
$env:REFRESH_TOKEN_SECRET=[guid]::NewGuid().ToString()
$env:APP_URL='http://localhost:3000'
$env:EMAIL_PROVIDER='mock'
$env:GEMINI_API_KEY=''
$env:NEXT_TELEMETRY_DISABLED='1'
New-Item -Force -ItemType Directory coverage | Out-Null
npm run lint
npx tsc --noEmit
npm run build
npm test -- --coverage --coverage.include=src/** --coverage.reportsDirectory=scratch/p0/locked --reporter=json --outputFile=coverage/locked.json
npx vitest run tests/bench
npx playwright install chromium
$env:AI_PROVIDER_MOCK='true'
npm run test:e2e
npm audit
npm audit --omit=dev
```

Check each exit code. Audit returns nonzero for existing findings. The extra coach test uses the actual graph and substitutes both provider operations. A passing harness only means it produced measurements and met its assertions. Count quality from labeled rows. Do not add the benchmark to the product test total.

## Local HTTP and browser experiments

Build from the checkout being measured. Every report records HEAD, so use the same clean revision for the image, driver and browser checks. The historical baseline used the original image and an additive development-only measurement harness before its first commit. Later runs on this branch will record a different hash. Compare versions in the [baseline](../../docs/engineering/baseline.md) because container tags can move.

```powershell
$image = "fitpro:bench-$(git rev-parse --short HEAD)"
docker build -t $image .
npm install --prefix "$env:TEMP/fitp0-lab" --ignore-scripts lighthouse@13.9.1
$env:BENCH_IMAGE=$image
foreach ($run in 1..3) {
  pwsh -NoProfile -File scripts/bench/run.ps1 -Image $image
  if ($LASTEXITCODE) { throw 'Inspect the disposable stack before retrying' }
  Copy-Item coverage/api.json "coverage/api$run.json"
  if ($run -eq 1) {
    pwsh -NoProfile -File scripts/bench/lab.ps1 -Lighthouse "$env:TEMP/fitp0-lab/node_modules/.bin/lighthouse.cmd"
    if ($LASTEXITCODE) { throw 'Inspect coverage/lab.json' }
  }
  docker compose -p fitpro-benchmark -f scripts/bench/compose.yml down -v
  if ($LASTEXITCODE) { throw 'Check cleanup before proceeding' }
}
node scripts/bench/report.mjs
docker stop fitp0-db fitp0-cache
```

The down command removes only the disposable benchmark project and its volumes. On failure inspect that project before running the same cleanup. Build and run on one UTC date away from the Monday IST boundary. The runner generates new ephemeral secrets for each launch. No worker or third-party provider runs. Inspect the generated files under coverage/report before copying to a new dated report directory. Never publish raw logs, traces, per-user payloads or environment files.

## Phase 2 dashboard experiment

Use the same runner checkout for both images. Build a baseline from application commit 8f2c4bf (the Phase 1 image at 2fd8602 has identical src and lockfile), then build the candidate. Stage the tested src or use a clean checkout. Run each image on its own fresh stack on the same UTC day. After setting up the disposable environment above, substitute the image tag in this block.

```powershell
pwsh -NoProfile -File scripts/bench/run.ps1 -Image fitpro:p2 -Dashboard
if ($LASTEXITCODE) { throw 'Inspect the benchmark run' }
node scripts/bench/history.mjs
if ($LASTEXITCODE) { throw 'Inspect the history comparison' }
```

Save coverage/api.json, dashboard.json and history.json separately per image before using the Compose teardown above. The dashboard report records build parent HEAD and staged src tree. Check the latter against the resulting commit. The original api.json streak explain remains a diagnostic of the old query. Use dashboard.json for the actual dashboard finds.

After the ordinary HTTP workload, four previously untouched UTC users with 25 workouts each receive 5,000 additional older workouts each for the second scenario. Their two-day streak and response must stay unchanged. Each scenario warms once per user, then runs three five-second closed-loop trials with one client per user. The client bumps the dashboard cache version before each request outside the latency timer. Throughput includes that step, response checks and draining in-flight requests. Unexpected status, shape, calculation or response drift aborts the run. Compare per-user body hashes across images.

Only this optional experiment briefly enables Mongo profiling on the disposable loopback database for one untimed request per trial. It replays the captured find commands with executionStats, including auth and target reads. Sum examined counts per request. Summed server milliseconds are coarse plan measurements, not wall time for parallel reads. No profiler runs during timed batches. The history probe checks identical IDs at offset 4,000 and compares read-only plans outside the HTTP trials. The day plan isolates the indexed date predicate and excludes legacy fallbacks.

## Phase 3 queue and index experiments

Run on the same UTC day, with no other workers or providers. Use the setup above for isolated secrets, mock email and the disposable test MongoDB. Run each application checkout with its matching Docker image and local processor source. For the baseline, copy only queues.mjs into scripts/bench from the candidate. Keep the checkout clean or stage the exact src. Record the source tree and compare with the application commit. Preserve each run's reports separately.

```powershell
$env:BENCH_IMAGE='fitpro:p3'
$env:MONGODB_URI='mongodb://127.0.0.1:37110/fitpro-bench-test'
$env:REDIS_URL='redis://127.0.0.1:16390'
$env:EMAIL_PROVIDER='mock'
$env:LOG_LEVEL='silent'
foreach ($i in 1..3) {
  pwsh -NoProfile -File scripts/bench/run.ps1 -Image $env:BENCH_IMAGE
  if ($LASTEXITCODE) { throw 'Inspect API run' }
  node --import tsx scripts/bench/queues.mjs
  if ($LASTEXITCODE) { throw 'Inspect worker run' }
  $folder = New-Item -ItemType Directory "coverage/trial-$i"
  Copy-Item coverage/api.json,coverage/queues.json $folder
  docker compose -p fitpro-benchmark -f scripts/bench/compose.yml down -v
  if ($LASTEXITCODE) { throw 'Inspect test stack' }
}
node scripts/bench/activity-index.mjs
```

The HTTP script primes catalogs and generates the entire backlog before consumers start. Then local BullMQ workers at concurrency three per queue run the actual processors. No schedulers or email workers run. Five evaluations fail once before processing. Measure elapsed drain time through the last completion, first-attempt age at processor entry, and successful processor time. Queue ages include time spent building the backlog. Check final depths, persisted counts and duplicate notification keys. This fixed-workload drain does not measure continuous production capacity.

The separate index experiment uses only loopback MongoDB on port 37109 and creates and drops uniquely named probe collections in fit-index-test. One warm-up pair precedes six alternating pairs. Each inserts 1,000 marked documents alongside 10,000 unmarked documents, clears the markers and then measures the sweep plan with one due record. It isolates the sparse index cost on synthetic water-shaped documents.

## Workload contract

- The container bootstraps real catalog definitions. The generator creates 1,000 synthetic accounts and profiles, 1,000 conversations, 1,000 ranking entries and settings, then 25 workouts, meals, hydration and BMI records per account. It cycles deterministic values using account and row indices and offsets of j² days plus 0–23 hours from UTC noon. History spans 576 days plus offsets. The date anchor is recorded. Generated IDs for users and activities are fixed. Credentials, ancillary IDs, catalog IDs and some timestamps vary. Ranking scores are fixtures independent of journal totals.
- API requests cycle UTC, Kolkata, New York and Auckland. A one-client login batch performs five real bcrypt logins per round, 15 per fresh stack to respect the IP limit. Other endpoints use synthetic JWTs signed through the application utility. Each client performs two session reads, one cold dashboard request, five warm requests, two history, two catalog, two ranking, one workout POST and one meal POST. Each batch finishes before the next one starts.
- The CSV's trial field denotes a round within a run. Latency uses nearest-rank percentiles through full response download. RPS is completed requests divided by wall time including client validation. Errors include exceptions, timeouts, non-success responses and invalid payload checks. Compute error rate as summed errors divided by summed requests. The summary uses medians of nine batch statistics per scenario and concurrency level. Never treat them as pooled percentiles.
- Read cache outcomes from application debug logs for dashboard keys alone. Hits divided by hits plus misses measures this workload. A telemetry mismatch fails the run. Mongo explain and serial query timings are outside timed HTTP batches. No profiler was enabled. Browser resource sizes include scripts requested during each navigation.

## Phase 4 offline coach

Use the disposable services and environment in “Quality and offline coach”. Leave the Gemini key empty, set `AI_VECTOR_SEARCH=false`, `AI_PROVIDER_MOCK=false` and `LOG_LEVEL=silent`. Set Redis to database 5 on the local test instance. Create the coverage directory first. Run `npx vitest run tests/bench` alone on an idle machine. The benchmark modules replace the Gemini client internally. The conversations test inserts temporary synthetic records, calls authenticated handlers and cleans up by random owner ID. Use a separate disposable database for regular tests.

For the baseline, make a separate clean checkout of 0685c722b5a792ee259c46520e387f0945339af4 and copy the four files under tests/bench from the Phase 4 implementation into it. Use the same installed lockfile dependencies and environment in both checkouts. Save each set of files before switching versions.

- `coverage/coach.json` contains 20 development examples and call counts. The updated observer checks for a new stream call on each question so direct responses cannot inherit the previous call.
- `coverage/coach-v1.json` contains the 102 question rows repeated three times and 12 independent proposal validations. Filter by trial before counting unique examples. Use reciprocal rank zero for misses. First-response time excludes rows without nonblank text. Elapsed time includes expected errors.
- `coverage/threads.json` contains three sets of ten sequential samples. Each begins after two unmeasured iterations on twelve 200-message threads. Each iteration lists all summaries then prepares one new turn on a distinct thread. No browser, network transport or provider inference is timed. Measure nearest-rank percentiles from sorted raw milliseconds using index ceil(p × sample count) minus one.
- Record `git rev-parse HEAD HEAD:src` with each result. A modified working tree reports its parent HEAD. Confirm identical application source with `git write-tree --prefix=src/` after staging the measured files.

## Phase 5 weekly coach

Use the disposable test setup above with MongoDB database `fitp5-test`, Redis database 6, no model key, vector retrieval disabled and silent logging. Run on an idle machine. Copy the output files after each run.

```powershell
npx vitest run tests/bench/weekly.test.ts
npx vitest run tests/bench/weekly-retry.test.ts
```

The first writes `coverage/weekly.json`. Each journal has eight synthetic entries per date for 14 full UTC days. Each iteration calls the authenticated previous-week handler and measures the two-week history reader separately. Each of three trials discards three warm-ups before measuring 20 iterations. All runs check fixed weekly totals and the history runs check every date.

For the original dashboard endpoint, use commit 5a3aa2d in a separate checkout with the weekly test copied over. Omit the readHistory import, history timing and history assertions. Record only trial and reviewMs. For the split-read variant, call readJournal with detail enabled sequentially for the first seven and last seven dates and concatenate the arrays in readHistory. In both the split and initial batched variants, replace calendar.format with the original formatInTimezone on the water date and timezone. The final version batches and reuses the formatter. Keep the same API assertions and fixture in each case.

The second writes `coverage/retry.json`. It runs three trials on new synthetic accounts with empty histories. Each trial discards one warm-up batch and measures five batches. A batch makes four concurrent authenticated POSTs for next week, then a separate replay. It requires one stored record and identical IDs. The spy counts real LangGraph workflow starts with provider calls disabled. To reproduce the pre-coordination variant in an isolated checkout, call getOrCreate directly for each POST, omitting the in-process promise map, Redis lease and second existence check while keeping the rate limit and atomic insert guard. The final version includes all three coordination measures. These temporary benchmark variants were never pushed as runtime releases.

Use nearest-rank percentiles and keep the trial ID, commit, source variant and run conditions with the results. Compare only like workloads. No percentile represents browser or live model latency.

## Phase 6 frontend

Install Playwright Chromium and Lighthouse as above. Run the same Phase 6 runner against both application images. Build each image from its own clean checkout with `docker build -t fitpro:p6-base .` or `docker build -t fitpro:p6-final .`. Record the source SHA in each checkout. Start from the disposable secrets, mock settings and coverage directory above. Keep the secrets identical between the container and fixture for each run. Run sequentially with other tests stopped.

```powershell
$env:MONGODB_URI_TEST='mongodb://127.0.0.1:37110/fitpro-bench-test'
$env:MONGODB_URI=$env:MONGODB_URI_TEST
foreach ($name in 'p6-base','p6-final') {
  $env:BENCH_IMAGE="fitpro:$name"
  docker compose -p fitpro-p6lab -f scripts/bench/compose.yml up -d
  if ($LASTEXITCODE) { throw "Compose failed" }
  Start-Sleep -Seconds 5
  Invoke-RestMethod http://127.0.0.1:33109/api/health
  pwsh -NoProfile -File scripts/bench/lab.ps1 -Lighthouse "$env:TEMP/fitp0-lab/node_modules/.bin/lighthouse.cmd"
  if ($LASTEXITCODE) { throw "Lab failed" }
  node --import tsx tests/bench/frontend.ts
  if ($LASTEXITCODE) { throw "Browser run failed" }
  New-Item -Force -ItemType Directory "coverage/$name" | Out-Null
  Copy-Item coverage/frontend.json,coverage/routes.json,coverage/*-390.png,coverage/*-1280.png "coverage/$name"
}
docker compose -p fitpro-p6lab -f scripts/bench/compose.yml down
```

Use the image source SHA for published rows. The default lab script records the runner checkout HEAD, which can differ. Keep screenshots local. Each browser trial starts a fresh context at 390 or 1280 by 844. The fixture seeds one synthetic profile with a measurement and 60 conversations of 120 entries each. Water writes and the following read use a deterministic stub with a 400 ms write delay. The test measures time from initiating the click to the displayed total, including browser automation overhead. The optimistic total is provisional.

Route sizes sum decoded resource bytes matching `.js` through network idle, including shared scripts and speculative route loads. The history metric sums both list and detail bodies. The ready timer ends at the first visible route selector and does not measure hydration or interactivity. Use Lighthouse for simulated mobile paint and blocking times. Compare medians and the raw ranges across three runs under the same conditions.

## Phase 7 operations

Use the disposable environment and coverage directory above. Build the baseline and candidate from their own checkouts. Use the candidate runner for both. Run the following against the dedicated local Compose project only. Each trial pauses each disposable dependency and unpauses it in a finally block. If interrupted, run `docker compose -p fitpro-p7lab -f scripts/bench/compose.yml unpause` before cleanup.

```powershell
$env:BENCH_IMAGE='fitpro:p6final'
docker compose -p fitpro-p7lab -f scripts/bench/compose.yml up -d
Start-Sleep -Seconds 5
New-Item -Force -ItemType Directory coverage/p7 | Out-Null
node scripts/bench/operations.mjs base /api/health /api/health
# Baseline writes rows and exits nonzero when it misses the simulated outages.
$env:BENCH_IMAGE='fitpro:p7final'
docker compose -p fitpro-p7lab -f scripts/bench/compose.yml up -d
Start-Sleep -Seconds 5
node scripts/bench/operations.mjs final /api/health/ready /api/health/live
docker compose -p fitpro-p7lab -f scripts/bench/compose.yml down
pwsh -NoProfile -File scripts/bench/restore.ps1
```

Each of three trials warms each endpoint five times, then measures 50 sequential loopback reads, reporting nearest-rank p50 and p95 in ms. Outage probes issue both reads concurrently. Repeat after recovery. Never pause shared services. See [worker and database recovery](../../docs/operations.md).
