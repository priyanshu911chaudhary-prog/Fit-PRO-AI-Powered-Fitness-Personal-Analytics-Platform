# Engineering roadmap and handoff

## Checkpoint

- [x] Verify public main and preserve existing work. Baseline application commit `40110cba7f98080fb5024ea6f4f5275996cdf566` on `enhancement/production-engineering`.
- [x] Inspect routes and persistence, document risks and run clean validation.
- [x] Build synthetic workloads, collect local HTTP, database, browser and offline AI evidence.
- [x] Phase 0 reviewed and Phase 1 authorized.
- [x] Reproduce refresh races, implement [session controls](authentication.md) and test legacy compatibility.

The baseline commit can be located with `git log -1 --format=%H -- docs/engineering/baseline.md`. The [audit](audit.md) and [results](baseline.md) describe the last validated snapshot. See [dependency triage](dependencies.md) for updated advisory counts. No real-provider or live deployment evidence is available. Disposable services must be recreated for another run.

- [x] Complete [Phase 2 dashboard and history measurements](phase-2.md) and verify first-read consistency.

- [x] Validate [Phase 3 queue recovery](phase-3.md) and document [operations](queues.md).

- [x] Validate [Phase 4 coach and evaluation](phase-4.md) at `7cdb867` with synthetic data and mocked providers.

- [x] Validate [Phase 5 weekly coaching](phase-5.md) at `9c62727` with approval, replay, progress and periodic review.

- [x] Validate [Phase 6 frontend quality](phase-6.md) at `bf5fdee` with browser regression checks and measured production builds.

- [x] Validate [Phase 7 production operations](phase-7.md) and publish the [engineering report](final-report.md) and [resume evidence](resume-evidence.md).

## Next action

Review [Phase 1 evidence](phase-1.md) and confirm proxy topology and OAuth configuration in staging before rollout. Review [Phase 2 tail latency and query plans](phase-2.md) alongside Phase 3 write latency and retry evidence. Review Phase 4 misses and verify Atlas and Gemini separately with approval for provider usage. Keep vector search disabled pending verification. Review Phase 5 adherence assumptions and single-replay latency. Review Phase 6 navigation timings and cold chart loads. Review the Phase 7 readiness threshold, audit findings and staging recovery plan before deployment.

## Ordered milestones

| Phase | Work in priority order | Evidence required before advancing |
|---|---|---|
| 1. Authentication and security | A03 sanitize logs and errors. A01/A02 centralize rotation and revocation, stage hashed per-device storage with legacy read compatibility, then address A04 and dependency triage O02. | Race, expiry, reuse, multiple devices, OAuth, CSRF, malformed input, cross-account, log and outage tests. Demonstrate rollback with legacy fixtures before any migration. |
| 2. MongoDB and APIs | D02 protect first BMI, D01 profile long histories and streak computation, then check pagination and day boundaries. | Matched explain plans, payloads, document and key counts, write overhead, timezone and known-value comparisons. Avoid summaries until justified. |
| 3. Redis and BullMQ | Q01/Q02 trace redundant work and missing evaluation delivery. Verify replica-set support before any transaction design. | Crash and restart, duplicate delivery, Redis and database outages, rank convergence, queue delays, retries and duplicate counts. Keep at-least-once semantics explicit. |
| 4. Applied AI | G01/G02 expand independent evaluation labels, improve lexical retrieval, gate vector verification, scope deterministic tools and bound conversation reads. | Freeze a new held-out split before tuning. Record safety, grounding, retrieval and latency separately by provider. Obtain approval before any paid calls. |
| 5. Weekly coach | Use weekly review data to show a proposed change, require confirmation and track later progress. | Verify ownership, idempotency, audit trail, cancel, replay and subsequent review across unit, integration and browser flows. |
| 6. Frontend | Address login contrast and target size. Profile login LCP and authenticated bundles before changing loading behavior. | Repeat mobile lab trials and desktop and narrow viewport journeys. Check accessibility manually. |
| 7. Operations | O01/O02 add worker visibility, dependency checks, recovery exercises and isolated CI benchmarks as justified. | Service failure drills, restore rehearsal and green gates. Review operational overhead before adding telemetry infrastructure. |

For each milestone review the diff, run applicable gates, compare matched workloads and update the evidence and changelog. Do not merge, deploy or make breaking changes without approval. The final report and four resume bullets depend on measured outcomes from later phases.

## Changelog

See the [phase-by-phase changelog](final-report.md#milestone-changelog-and-measurements) for application commits, results and trade-offs.

Phase 0 added the coverage provider, local benchmarks and findings register. Rollback consists of reverting the baseline tooling commit on the feature branch. No application schema, production data or deployment configuration changed.
