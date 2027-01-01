# fit-PRO

[![CI](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/actions/workflows/ci.yml/badge.svg?branch=enhancement%2Fproduction-engineering)](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/actions/workflows/ci.yml)

**A personal fitness journal with progress reviews and an AI coach grounded in your training and nutrition history.**

[Open the live app](https://fit-pro.live) · [Explore the source](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform)

fit-PRO brings workout, meal, hydration, and body measurement logs into one place. It turns those logs into weekly progress against personal goals and lets users ask a streaming AI coach questions about their own activity.

## What it does

- **Track daily activity:** log workouts from an exercise catalog, meals from a nutrition catalog, water, and body measurements.
- **Review progress:** see trends and compare weekly workouts, protein, and hydration with personal targets.
- **Get contextual coaching:** ask Gemini for practical guidance. A LangGraph workflow can retrieve relevant Fit-PRO references and read the signed-in user's recent logs through scoped tools.
- **Build a plan:** generate and save meal and workout plans using the user's profile and the app's catalogs.
- **Keep the journal available on mobile:** responsive layouts and installable web app support.

## Product views

![Fit-PRO landing page](docs/screenshots/landing.png)
![Device session controls with synthetic accounts](docs/screenshots/session-panel.png)

## Architecture

```mermaid
flowchart LR
  Browser --> Web[Next.js API]
  Web --> Mongo[(MongoDB)]
  Web --> Redis[(Redis and BullMQ)]
  Redis --> Worker[Background workers]
  Worker --> Mongo
  Worker --> Delivery[Email and push]
```

## Coach workflow

```mermaid
flowchart LR
  Request[Authenticated question] --> Policy[Scope and safety checks]
  Policy --> Direct[Local answer or clarification]
  Policy --> Graph[LangGraph]
  Graph --> Data[Scoped journal tools]
  Graph --> Sources[Reference retrieval]
  Data --> Model[Gemini]
  Sources --> Model
  Model --> Check[Validate and stream]
```

## Built with

| Area | Technologies |
| --- | --- |
| Web app | Next.js App Router, React, TypeScript, Tailwind CSS |
| API and validation | Next.js Route Handlers, Zod |
| Data and jobs | MongoDB, Mongoose, Redis, BullMQ |
| AI | Gemini, LangChain, LangGraph, optional MongoDB Atlas Vector Search |
| Delivery | Docker, Render, GitHub Actions, Playwright, Vitest |

## Run locally

Requirements: Node.js 24, Docker, and the repository's `.env.example` values configured for local MongoDB and Redis.

```powershell
npm ci
Copy-Item .env.example .env
docker compose up -d mongodb redis
npm run seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). In a second terminal, run `npm run worker:dev` to process queued email and notification work. Local email defaults to a mock provider; real Gemini coaching requires a server-side `GEMINI_API_KEY`.

## Verify changes

Use a dedicated MongoDB database whose name includes `test`, plus a disposable Redis instance. The test guard refuses unsafe database targets. The E2E setup uses mock email and AI providers, so it does not send messages or consume Gemini quota.

```sh
npm run lint
npx tsc --noEmit
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

## More detail

- [Final engineering report and changelog](docs/engineering/final-report.md)
- [API contracts and persistence](docs/contracts.md)
- [Probe, logging and recovery runbook](docs/operations.md) and [failure drill results](docs/engineering/phase-7.md)
- [System overview](docs/architecture.md)
- [Deployment and operations](docs/deployment.md)
- [Configuration](docs/configuration.md)
- [AI coach and plans](docs/ai-coach.md) and [offline evaluation results](docs/engineering/phase-4.md)
- [Weekly coach](docs/ai-coach.md#weekly-coach) and [approval, progress and performance results](docs/engineering/phase-5.md)
- [Frontend performance, accessibility and browser measurements](docs/engineering/phase-6.md)
- [Test strategy](tests/README.md)
- [Engineering baseline and reproducible local benchmarks](docs/engineering/baseline.md)
- [Render free-tier limitations](docs/free-tier.md)

## Health and safety

AI coaching and fitness calculations are informational, not medical advice. Consult a qualified health professional before making significant changes to diet or exercise.

**License:** No license file is currently included.
