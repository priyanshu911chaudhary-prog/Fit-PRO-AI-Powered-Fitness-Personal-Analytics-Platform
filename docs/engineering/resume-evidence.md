# Fit-PRO resume evidence

## Four verified bullets

- Built a Next.js fitness journal with workout, meal, hydration and biometric tracking and an approval-based weekly coach. Reduced mobile JavaScript loaded on three authenticated routes by 25% in local Chromium tests.
- Implemented MongoDB outboxes and BullMQ recovery for activity processing, reducing starting jobs by 33% and median queue drain time by 29% in a 510-write benchmark.
- Developed a LangGraph coach with scoped journal tools and retrieval, raising lexical Recall@2 from 53% to 86% on 36 offline questions and reducing mock model calls by 79% across 102 prompts.
- Hardened refresh-token rotation and built Docker and GitHub Actions reliability checks. Verified one refresh successor per concurrent burst and detected all six simulated dependency outages with active readiness probes.

## Evidence ledger

| Claim and status | Measurement and calculation | Conditions and limitations | Implementation and revision |
|---|---|---|---|
| Full stack and browser delivery • Verified | (1,446,733 − 1,082,504) / 1,446,733 = 25.18% fewer decoded script bytes per route | Three cold Chromium contexts per route at 390 × 844, local Docker builds. Dashboard, coach and water include prefetch. Deferred chunks can load later. The weekly goal requires explicit user approval. | [Dashboard](../../src/features/dashboard/components/biometric-progression-card.tsx), [weekly workflow](../../src/lib/ai/weekly-workflow.ts), [9c62727](phase-5.md), [bf5fdee](phase-6.md) |
| Queue work • Verified | 765 → 510 starting jobs, 255 / 765 = 33.33% fewer. Median drain 5.21 → 3.69 s, approximately 29% lower | Three local Docker drains per snapshot. 1,000 synthetic users and 100,000 initial rows. Write p95 rose. External delivery can still repeat. | [Activity events](../../src/lib/queues/activity.ts), [9ee84e6](phase-3.md) |
| Retrieval and routing • Verified offline | 19/36 → 31/36 = +33.33 percentage points. (204 − 42) / 204 = 79.41% fewer mock attempts | [Versioned set](../../tests/bench/coach-v1.ts), 102 synthetic prompts including 36 lexical cases. Shared author and interim review. No paid inference, cost or live-answer claim. | [Graph](../../src/lib/ai/coach.ts), [7cdb867](phase-4.md) |
| Security and operations • Verified locally | One successor in each of nine bursts per image at widths 10, 25 and 50. Readiness correctly classified 6/6 pauses versus 0/6 previously | 255 refresh requests per image, Windows Docker. Three pauses per dependency using MongoDB 7 and Redis 7. No uptime or attack resistance estimate. | [Rotation](authentication.md), [6e72e44](phase-1.md), [readiness](../../src/app/api/health/ready/route.ts), [Phase 7 results](phase-7.md) |

## How to discuss the design

- **Why server rendering and lazy charts?** Inspect mobile loading and compare the first chart split with the viewport-triggered version. Rendering meaningful HTML improves paint while data readiness and chart interactivity have separate costs.
- **What happens when Redis fails after an insert?** The activity document includes the pending marker. Workers recover due events and use leases and deduplication. Explain why a provider accepting a request before timing out still needs reconciliation.
- **What should an LLM decide?** Compute journal totals and authorization on the server. Use retrieved sources and bounded context for language generation. Explain the separation between retrieval recall, deterministic routing and answer quality.
- **Why two health endpoints?** A responsive web process can have a stalled database connection. Run active probes with deadlines, keep Redis optional for basic readiness and verify job progress separately. A warm heartbeat can coexist with growing backlog.

## Claims to exclude

- **Implemented but not quantitatively verified in production** — token accounting from provider metadata, real-provider fallback behavior, user adherence and production response times.
- **Experimental** — optional Atlas vector retrieval and alternative queue scheduling experiments. No verified live semantic search score.
- **Not implemented** — offline activity synchronization, an external telemetry collector and automated production failover. The local restore rehearsal establishes no production recovery objective.
