# PR 4 release review

A clean `npm ci` followed by `npm audit --audit-level=low` and `npm audit --omit=dev --audit-level=low` returned zero reported vulnerabilities in both scopes. The original PR head 187d573 reported 15 affected entries overall (7 high, 8 moderate) and 11 production entries (7 high, 4 moderate). Counts include transitive parents and can change with the registry. CI now checks the complete installation at the low threshold.

- Removed Mailgen and its inlining tree. The existing local HTML template now escapes personalized content and validates action links, with the original text alternative and transport interface. Verify the simpler presentation in staging.
- Upgraded BullMQ to 6.9.13, including patched cron-parser and semver. Queue connections now use the Redis backend client. The admin read preserves a separate paused count and checks the current database role. The scheduler regression uses the current scheduler API.
- Updated shadcn to 4.24.1 to remove the affected development dependency path. The existing stylesheet import is retained.
- This scan covers the npm dependency graph. Historical counts and audit policy below describe previous revisions. See [deployment checks](../deployment.md#pr-4-release-checks).

## Release evidence for 187d573 → b6d774d

The original image had 215 Debian and 52 Node package findings, including one critical and 36 high entries combined. The final image uses pinned Node 24 Alpine, retains the installed package database and CA bundle, and omits the shell and npm. With the same local Trivy database downloaded on 2027-01-01 UTC, Trivy detected Alpine 3.25.1, eight OS packages and 273 Node packages and reported zero findings. Package counts can repeat a CVE. This does not establish the security of the Node binary, build stages, bundled code or live infrastructure. Repeat with a fresh database before release using `trivy image --scanners vuln --list-all-pkgs --format json fitpro:ci` after the [image smoke test](../deployment.md#pr-4-release-checks).

The local Redis canary verified v6 consumed a v5 job and read its existing schedule. After one warmup, worker creation through completion of 100 preloaded no-op jobs at concurrency three took 46.37, 48.14, 46.40 ms before and 38.38, 41.10, 38.10 ms after. This excludes enqueue time and real external work.

| Local Docker check | 187d573 | b6d774d |
|---|---:|---:|
| Image size in bytes | 242,037,918 | 212,529,058 |
| Readiness trial p95 in ms | 19.11, 8.75, 11.89 | 10.15, 13.57, 9.81 |
| Liveness trial p95 in ms | 6.04, 3.73, 9.29 | 5.87, 6.63, 7.79 |
| Simulated outages detected | 6/6 | 6/6 |

The [operations benchmark](../../scripts/bench/operations.mjs) used 50 requests per route per trial. Median liveness p95 rose from 6.04 to 6.63 ms. Three local trials cannot predict production latency. Both entry points ran locally. The Render command produced healthy readiness, login HTTP 200, an expiring worker heartbeat and exit code zero after SIGTERM. Providers were mocked.

## Phase 1 dependency review

The [baseline](baseline.md) recorded 25 affected entries in npm audit. This update uses the existing package.json version ranges. It updates the locked build tooling (including cross-spawn and Vite), Mongoose and MongoDB dependencies, Axios, es-toolkit, YAML and selector parsing tools and mailparser. Updating mailparser removes the old html-to-text subtree. No application dependency ranges, overrides or deployment settings change.

| npm audit | Critical | High | Moderate | Total |
|---|---:|---:|---:|---:|
| Before, all | 2 | 11 | 12 | 25 |
| After, all | 0 | 7 | 8 | 15 |
| Before, omit dev | 0 | 8 | 6 | 14 |
| After, omit dev | 0 | 7 | 4 | 11 |

These are affected package entries reported by the registry, including transitive parent packages. Both post-change audit commands exit nonzero. These counts do not measure exploitable application paths. Recheck with `npm ci`, `npm audit` and `npm audit --omit=dev` as the registry changes.

- Mailgen 2.0.36 uses Juice 8.1.0. Its Cheerio and resource inlining dependencies include css-what and domutils. Review template inputs and test verification and reset email rendering before changing the mail toolchain.
- BullMQ 5.81.5 uses cron-parser 4.9.0 and a pinned semver. The registry recommends a breaking BullMQ upgrade. Exercise scheduling, retries and existing job compatibility separately before adopting it.
- The additional development findings involve shadcn and the ts-morph chain. Keep CLI changes separate from runtime authentication.
- To revert this dependency update independently, revert the lockfile commit and rebuild with a clean install. This reintroduces advisories. Keep the [session-aware backend](authentication.md) in place.

## Phase 7 gate

The repeated production audit reported 0 critical, 7 high and 4 moderate affected entries. At that revision CI ran `npm audit --omit=dev --audit-level=critical` on the locked installation, so critical findings or a failed scan block validation. High and moderate findings remained unresolved at that checkpoint. The high entries traced to domutils through the email HTML toolchain. Track the registry report and validate rendering and queue compatibility before dependency upgrades. This gate covers npm production dependencies only. It does not assess the OS packages in the container. The production Dockerfile pins the Node 24 base digest and keeps a non-root runtime. Refresh the digest deliberately and rerun the build, queue and recovery checks when updating.
