# Fit-PRO engineering audit

Snapshot of public main at 40110cba7f98080fb5024ea6f4f5275996cdf566. This register distinguishes observed code paths from possible consequences. No production host, account, or deployment was tested.

## Request and data flow

- App Router pages in `src/app` mount feature components and hooks in `src/features`. React Query keys for dashboard, water and weekly review include user IDs. The client dashboard imports Recharts through biometric-progression-card. Measure authenticated routes before splitting components.
- Route handlers use Zod validators, Mongoose models and shared wrappers. `withHandler` connects MongoDB before invoking the handler. `withAuth` verifies a cookie or bearer JWT and reads the user's token version even on a dashboard cache hit. Optional auth permits anonymous ranking reads. Google callback compares state against a cookie. Logout increments tokenVersion and removes both refresh values when access verification succeeds.
- User and Profile store identity and onboarding. WorkoutLog and MealLog reference Exercise and FoodItem and have user/date and user/creation indexes. WaterLog and Bmi index user/date. History uses offset plus count and can reload matching rows for day totals. Weekly review filters a date window with legacy creation-time fallback. Dashboard streak has different requirements.
- Cache-aside uses namespace counters, expiring JSON and one in-process promise per key. Dashboard TTL is 30 seconds and includes user and timezone. Exercise and food snapshots last 600 seconds. The rate limiter uses Lua for INCR and expiry. Login's email limit fails closed and its IP limit fails open.
- Ranking reads a weekly Redis sorted set backed by MongoDB entries unique on user/week. Settings, week status and recovery records are separate. BullMQ handles email, leaderboard work and notifications. Jobs use retry/backoff and some deterministic IDs. Workers handle SIGTERM and SIGINT. Delivery guarantees require separate fault testing.
- Coach SSE and chat use authenticated context. LangGraph retrieves references, asks Gemini to choose tools and conditionally invokes LangChain readers in parallel. The final answer streams separately. The coach has a 45-second deadline and avoids replay after emitting text. The built-in test shortcut bypasses the graph, so the benchmark substitutes only the provider. Plan generation uses schema validation and catalog assembly.
- The Dockerfile builds standalone Next and worker artifacts in stages and runs as a non-root user. Render starts both processes on one instance through `deploy/render-start.mjs`. Compose and nginx provide additional deployment configurations. Environment validation in `src/lib/env.ts` permits build-time fallback and rejects invalid production runtime configuration. No live settings were inspected.
- GitHub Actions uses Mongo 7 and Redis 7 services, Node 24, npm ci, lint, TypeScript, Vitest, build and Chromium. ESLint excludes scripts and tests. Vitest runs files serially. Playwright seeds a guarded test database and uses a development server. Existing docs cover architecture, configuration, deployment, free-tier constraints and coaching. See [measurements](baseline.md) for omissions and [plan](roadmap.md) for sequencing.

## Findings register

Paths are relative to src unless indicated. Severity reflects potential impact. Regression risk describes the proposed change.

| ID | Location | Observed behavior and concern | Severity | Proposed change and benefit | Regression risk | Verification |
|---|---|---|---|---|---|---|
| A01 | app/api/auth/refresh/route.ts POST and GET, auth/me/route.ts restoration, models/user.ts 90–101 | Current and previous refresh JWTs are stored directly on one account. Separate reads and saves allow competing rotations. GET lacks POST's 30-second grace handling. | High | Consolidate rotation with conditional writes and hashed device sessions to bound replay and preserve parallel requests. | High, existing sessions | Barrier-synchronized refresh, stale replay, legacy migration, multiple devices and revoke tests |
| A02 | lib/env.ts 15–18, lib/auth/cookies.ts 6–7, app/api/auth/logout/route.ts 9–27 | Validated defaults are 15 minutes and 7 days. Cookies last 7 and 30 days. Expired access skips server revocation at logout. | High | Derive cookie ages from configuration and support revoking the presented session after access expiry. | High, returning users | Fake clocks, scoped cookies, logout and restoration journeys |
| A03 | lib/api/with-handler.ts path logging, lib/logger.ts redact, lib/api/api-error.ts createErrorResponse | Concrete paths can include verification or reset tokens. Key redaction does not sanitize strings. Unexpected errors keep their message in production. | High | Log route templates and return a generic unexpected-error envelope to reduce disclosure. | Medium, client error handling | Synthetic marker in path and exception, assert absent from logs and response |
| A04 | lib/api/rate-limit.ts 20–33, auth/login/route.ts 17–35 | Header priority assumes upstream sanitation. Missing headers share one fallback bucket. Actual ingress behavior unknown. | Medium | Document trusted ingress and verify normalization to avoid incorrect attribution. | Medium, shared networks | Local proxy chain and Redis outage tests |
| D01 | app/api/dashboard/stats/route.ts 22–62 | Every cache miss reads all workout dates for streak. Explain returned all 25 fixture rows with indexed user lookup. No collection scan established. | Medium | Compare covered reads and incremental date windows on long histories to reduce document work. | High, streak semantics | Long streaks, gaps, duplicate days, legacy dates, DST and explain |
| D02 | same file 37–48 | A GET inserts a BMI baseline when history is empty. Independent simultaneous misses can each observe empty history. | Medium | Evaluate idempotent initialization to avoid duplicates. | Medium, first visit | Concurrent first reads from different timezones with no initial measurement |
| Q01 | app/api/workout/route.ts 38–80, meal/route.ts 96–142, lib/queues/jobs.ts 249–273 | Writes await score recomputation then enqueue another recalculation. Evaluation enqueue may return false after persistence with no durable evaluation event. | High | Trace each effect, test process interruption and evaluate atomic event persistence before moving work. | High, freshness and retries | Compare committed records, backlog, ranks and notification counts after restart |
| Q02 | lib/leaderboard/redis-ranking.ts 49–64, recomputation.ts 226–242 | Redis update failures are caught before pending Mongo recovery entries are cleared. A populated sorted set can lag. | Medium | Propagate delivery status and reconcile to restore ordering. | Medium, duplicate replay | Interrupted sorted-set update followed by retry and rank comparison |
| G01 | lib/ai/knowledge.ts retrieveLexicalKnowledge, retrieval.ts retrieveKnowledge, root render.yaml | Six references use exact terms. Optional vector results follow lexical hits and share a three-result cap. Render configuration disables vectors. | Medium | Measure ranking on new labeled queries before enabling semantic retrieval. | Medium, relevance and cost | Recall, reciprocal rank, trace of actual vector execution |
| G02 | lib/ai/coach-session.ts 12–38, models/coachConversation.ts messages | Conditional append protects existing client IDs but returns the growing document before slicing history. New conversations have no prior ID scope. | Medium | Design bounded reads and turn idempotency to limit growth and duplicate invocation. | High, saved conversations | Large histories, concurrent first turns, interrupted streams and replay |
| F01 | features/dashboard/hooks/use-dashboard.ts, components/biometric-progression-card.tsx under features/dashboard | Client chart dependency is present. Authenticated bundle impact is unmeasured. | Low | Record route traces before considering lazy loading. | Medium, chart shift | Desktop and narrow viewport loading, keyboard access and CLS |
| O01 | app/api/health/route.ts GET, deploy/render-start.mjs at root | Mongo determines HTTP status. Redis failure can return 200 degraded. No worker heartbeat in this probe. | Medium | Distinguish liveness, dependency readiness and worker status. | Medium, restart loops | Disable dependencies individually on isolated infrastructure |
| O02 | root package-lock.json and .github/workflows/ci.yml | Baseline npm audit reported 25 affected package entries including two critical. CI has no audit step. Reachability unverified. | High | Separate development and runtime paths and validate minimal updates to reduce exposure. | Medium, transitive upgrades | Compare full and omit-dev reports, clean install and full gates |
| F02 | features/auth/components/auth-mode-tabs.tsx 8 and auth-login-form.tsx 84 | Lighthouse flagged Create account contrast and Show password target size on login. | Medium | Adjust contrast and hit area for readability and touch access. | Low, layout | Repeat mobile lab and keyboard checks |

## Route inventory

The 47 route files under src/app/api expose the following explicit methods. This inventory excludes implicit framework responses.

| Path | Methods |
|---|---|
| /api/admin/queues | GET |
| /api/ai/chat | POST |
| /api/auth/change-password | POST |
| /api/auth/forgot-password | POST |
| /api/auth/google/callback | GET |
| /api/auth/google | GET, POST |
| /api/auth/login | POST |
| /api/auth/logout | POST |
| /api/auth/me | GET |
| /api/auth/microsoft/callback | GET |
| /api/auth/microsoft | GET, POST |
| /api/auth/refresh | POST, GET |
| /api/auth/register | POST |
| /api/auth/resend-verification | POST |
| /api/auth/reset-password/[token] | POST |
| /api/auth/verify-email/[token] | GET |
| /api/auth/verify-email | POST |
| /api/bmi | POST, GET |
| /api/coach/conversations/[id] | GET, DELETE, PATCH |
| /api/coach/conversations | GET, POST |
| /api/coach | POST |
| /api/dashboard/stats | GET |
| /api/dashboard/weekly-review | GET |
| /api/exercises | GET |
| /api/foods | GET |
| /api/health | GET |
| /api/leaderboard/preferences | GET, PATCH |
| /api/leaderboard/reconcile | POST |
| /api/leaderboard | GET |
| /api/meal/[id] | DELETE |
| /api/meal/ai/generate | POST |
| /api/meal/ai/savedplan | GET |
| /api/meal | POST, GET |
| /api/notifications/[id] | PATCH |
| /api/notifications/preferences | GET, PATCH |
| /api/notifications/push/subscribe | GET, POST, DELETE |
| /api/notifications/read-all | PATCH |
| /api/notifications | GET |
| /api/notifications/unsubscribe | GET, POST |
| /api/profile | GET, POST, PATCH |
| /api/water/[id] | DELETE |
| /api/water | POST, GET |
| /api/water/today | GET |
| /api/workout/[id] | DELETE |
| /api/workout/ai/generate | POST |
| /api/workout/ai/savedplan | GET |
| /api/workout | POST, GET |
