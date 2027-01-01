# Phase 1 dependency review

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

The repeated production audit reported 0 critical, 7 high and 4 moderate affected entries. CI runs `npm audit --omit=dev --audit-level=critical` on the locked installation, so critical findings or a failed scan block validation. High and moderate findings remain visible and unresolved. The high entries currently trace to domutils through the email HTML toolchain. Track the registry report and validate rendering and queue compatibility before dependency upgrades. This gate covers npm production dependencies only. It does not assess the OS packages in the container. The production Dockerfile pins the Node 24 base digest and keeps a non-root runtime. Refresh the digest deliberately and rerun the build, queue and recovery checks when updating.
