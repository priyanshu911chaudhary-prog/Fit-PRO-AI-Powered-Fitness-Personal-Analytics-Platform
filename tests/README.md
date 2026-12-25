# Test guide

Fit-PRO uses Vitest for unit, component, API, and MongoDB/Redis integration tests, and Playwright for browser journeys.

## What runs where

| Suite | Covers |
| --- | --- |
| `tests/unit` | Validation, calculations, auth tokens, notifications, leaderboards, caching, and AI plan grounding |
| `tests/components` | User-facing form and metric component behavior |
| `tests/api` | Route contracts, auth refresh, rate limits, catalogs, dashboard, journals, and leaderboards |
| `tests/integration` | Database persistence, concurrency, queues, outboxes, schedulers, and worker recovery |
| `tests/e2e/journeys` | Account lifecycle, journal flows, AI coach, authorization, responsive screens, UI resilience, and app launch |

## Run locally

Use a disposable Redis instance and set both MongoDB variables to a dedicated database whose name contains `test`. The safety guard aborts when the test database is missing or looks like a production database. Never point tests at your live database.

```powershell
Copy-Item .env.example .env
```

Set `MONGODB_URI` and `MONGODB_URI_TEST` to a local database such as `mongodb://127.0.0.1:27017/fit-pro-test`, and set `REDIS_URL` to your disposable Redis instance. Then run:

```sh
npm run lint
npx tsc --noEmit
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

To run one suite, use `npx vitest run tests/unit` or replace `tests/unit` with `tests/api`, `tests/components`, or `tests/integration`. Playwright uses port `3100` and the same guarded test database.

## CI behavior

GitHub Actions provisions MongoDB and Redis, installs the locked dependencies, and runs lint, TypeScript, Vitest, the production build, and Playwright journeys. CI sets mock email and AI providers. Those checks do not send real email, use a real Gemini key, or validate OAuth provider credentials.

The test files are the source of truth for current scenarios. This guide intentionally avoids fixed case counts, which change as coverage evolves.
