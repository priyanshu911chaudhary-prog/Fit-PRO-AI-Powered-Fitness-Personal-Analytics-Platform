# Fit-PRO engineering report

[Pull request 4](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/pull/4) on `enhancement/production-engineering` covers the work from main 40110cb through release candidate b6d774d. The release remains subject to review. [Resume evidence and interview notes](resume-evidence.md) are separate.

## Architecture and product

The original Next.js application already used MongoDB, Redis, BullMQ and Gemini. The audit found divergent refresh successors, growing journal scans, duplicate queue work, model calls for deterministic questions and dependency checks that trusted connection state. The final design keeps TypeScript, React, Tailwind, Next.js and Node.js. Mongoose owns durable journal state. Redis accelerates reads and supports BullMQ. The LangGraph coach uses scoped tools, deterministic calculations and optional Gemini generation. The user approves weekly goals. Render runs separate web and worker processes on a shared instance. Docker Compose can separate them. See [system design](../architecture.md), [API and data guide](../contracts.md) and [deployment](../deployment.md).

## Milestone changelog and measurements

These are phase-specific comparisons. Different phases used different synthetic workloads. Percentages cannot be added together or treated as production performance. Follow the [reproduction instructions](../../scripts/bench/README.md) and the linked reports for trial distributions, fixture definitions and rollback decisions.

| Phase and commit | Verified result | Trade-off |
|---|---|---|
| [0 • d749506](baseline.md) | Established matched local benchmarks, audit and regression baseline | Synthetic data, shared host |
| [1 • 6e72e44, 2fd8602](phase-1.md) | Replaced divergent refresh results with one successor in each burst, including 50 simultaneous requests. Preserved legacy reads | Refresh timing varied. Active sessions and revocation need staging checks |
| [2 • ee535fc](phase-2.md) | In the 5,025-workout case, streak reads examined 6 documents instead of 5,025. Median batch p95 fell from 185.89 to 163.48 ms | Short active streak. p99 rose from 191.31 to 367.57 ms |
| [3 • 9ee84e6](phase-3.md) | Embedded activity outboxes and idempotent consumers reduced starting jobs 765 → 510 and median drain 5.21 → 3.69 s | At 50 clients workout and meal write p95 rose 21.64% and 29.65% |
| [4 • 7cdb867](phase-4.md) | Mock provider attempts 204 → 42 over 102 prompts. Lexical Recall@2 19/36 → 31/36, MRR 0.51389 → 0.80556 | Retrieval p95 increased. No live provider savings measured |
| [5 • 2980070, 9c62727](phase-5.md) | Redis startup waiters 0/150 → 150/150 successful. Concurrent weekly workflow starts 60 → 15. Weekly handler p95 19.25 → 8.41 ms | Single replay p95 rose 6.27 → 8.40 ms |
| [6 • bf5fdee, b7fcca1](phase-6.md) | Mobile login Lighthouse LCP 3.81 → 0.91 s. Initial chat bytes 72,189 → 20,428. CI exposed a water test race and the correction verifies the exact DELETE response | First-visible times rose. Browser tests cover a limited device set |
| [7 • db439c6, 39784b0, edade05, 519c83b](phase-7.md) | Detected 6/6 dependency pauses versus 0/6 before. Verified heartbeat expiry, graceful shutdown and a synthetic restore | Readiness p95 increased 2.70 ms. No live recovery guarantee |

## AI and release evidence

The last paired offline evaluation scored 19/20 development tool selections, 21/24 analytics cases, 6/6 missing-data cases, 24/24 local refusals, 5/6 clarifications, 6/6 simulated outage cases and 12/12 plan acceptance decisions. The four valid plans passed. The evaluation uses synthetic prompts and mocked provider output. It cannot establish live faithfulness, medical safety, semantic search quality or cost.

The Phase 7 run passed 419 Vitest tests and 45 Chromium tests, zero failed or skipped, plus six separate benchmark suites. Statements, branches, functions and lines measured 51.77%, 39.57%, 39.53% and 52.46% respectively. Lint, TypeScript, production builds, Docker drills and diff review passed. GitHub Actions uses isolated MongoDB and Redis, mock providers, dependency scanning and offline benchmarks. The workflow does not deploy. Render may independently auto-deploy a connected branch.

The [final PR review](dependencies.md) on b6d774d passed 430 Vitest tests, 45 Chromium tests, six separate offline benchmarks, lint, type checking, production builds, both Compose checks and runtime drills. There were no test failures or skips. Statement, branch, function and line coverage were 52.12%, 40.60%, 39.86% and 52.82%. Both npm audits and the local final-image package scan reported zero findings.

## Before rollout

Review [dependency scans](dependencies.md), [session migration](authentication.md), [queue ordering](queues.md), [restore and monitoring](../operations.md) and the [roadmap](roadmap.md). Follow the [release checklist](../deployment.md#pr-4-release-checks) for Render settings and the coordinated BullMQ upgrade. Prioritize transactional email verification, tail latency, real backup availability, provider configuration and a staging recovery drill. The demo previously returned HTTP 429. During final review a request timed out and a retry returned HTTP 200. These checks cover the existing site. The FastAPI experiment, main branch and production secrets remain unchanged.
