# Phase 1 validation and changelog

Starting at `d7495062d9d4efdd499f8649970a9a57a81dbfa0` on enhancement/production-engineering, regression tests reproduced divergent refresh successors and double use of a password reset. The [session changes](authentication.md) add conditional rotation, per-session revocation, legacy reads, password invalidation and hardened OAuth, request and cache boundaries. The separate [lockfile update](dependencies.md) reduces affected entries from 25 to 15. Seven high and four moderate production entries remain open.

![Profile session management with synthetic accounts](../screenshots/session-panel.png)

## Checks before each commit

| Snapshot | Authentication | Dependency update |
|---|---|---|
| Commit | 6e72e44686250632dda573bb21ee836e494dc860 | 2fd86026b2a76d27e502c35930f6493b5c88bf54 |
| Lint, TypeScript, diff checks | Passed | Passed |
| Unit / component / API / integration | 200 / 7 / 85 / 72 | 200 / 7 / 85 / 72 |
| Chromium | 36 passed | 36 passed |
| Failed / skipped | 0 / 0 | 0 / 0 |
| V8 statements / branches / functions / lines (%) | 46.60 / 34.39 / 33.21 / 47.29 | 46.67 / 34.50 / 33.30 / 47.36 |
| Web, worker, Docker builds | Passed | Passed |
| Offline coach benchmark | Passed | Passed |
| HTTP failures / samples | 0 / 4,095 | 0 / 4,095 |
| Sum of timed HTTP batches | 23.06 s | 22.63 s |
| Dashboard cache hits / misses | 1,275 / 255 | 1,275 / 255 |

Precommit runners saw the parent HEAD. Both staged source trees matched the resulting commits at `133bc4ecf885490f11c912d54d211dc38d4a5ed8`. The second run used a clean npm ci with lockfile blob `08cfd161f2d20d417a70f91fc00053c92aafb2f3`. Coverage includes src/**. The separate offline benchmark and screenshot replay are excluded from test totals.

## Concurrent refresh

One fresh Docker stack per column, using the [baseline environment](baseline.md) and [HTTP workload](../../scripts/bench/README.md) with 1,000 synthetic users and 100,000 initial activity records. Run [the session experiment](authentication.md#reproduction) immediately afterwards on the warm app. Each trial starts with a new login and uses the preceding burst's successor for the next burst. Each column covers 255 refreshes plus three follow-up checks. All nine bursts in each run returned exactly one new successor and each successor worked. The pre-fix integration test returned eight different tokens for eight requests.

| Concurrent requests | 6e72e44 median batch p95 in ms (range) | 2fd8602 median batch p95 in ms (range) |
|---:|---:|---:|
| 10 | 44.54 (36.62–53.93) | 48.98 (48.01–66.58) |
| 25 | 93.14 (92.95–100.43) | 112.27 (95.19–124.78) |
| 50 | 181.80 (177.64–192.88) | 193.87 (192.56–209.11) |

Each median covers three bursts. The second image had higher observed refresh p95 at all three widths. Separate local runs on shared hardware cannot isolate dependency effects. There is no matched pre-fix latency baseline or production capacity claim. The supported achievement is atomic device-bound rotation verified under concurrent load.

## Handoff

Review [rollout and rollback](authentication.md#compatibility-and-rollback) before deployment. Confirm trusted ingress, canonical origin, legacy account mappings and live provider redirects in staging. No live OAuth, paid models, production deployment or destructive migration ran. Account export and deletion await retention decisions. Review this phase before starting database work.
