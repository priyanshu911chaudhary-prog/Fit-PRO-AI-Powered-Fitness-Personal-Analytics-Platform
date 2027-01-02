# Phase 11.2 · Account access and journal setup

## Scope

Login and registration retain their server-rendered inputs, account tabs, provider handlers, redirect handling and existing desktop illustration. The illustration now sits on a CSS track, with the same responsive image sizes. Authentication and recovery use scoped styles, larger fields and controls, visible keyboard focus and persistent inline errors for reset and resend failures. Password recovery keeps its generic result even on delivery failure. The seven paths include both email verification routes.

The wizard keeps its hook, estimates, selection values and profile submission contract. Native buttons expose selected values to keyboard and screen reader users. A step change focuses the new heading and brings progress back into view. A short CSS entry transition replaces the previous motion wrapper and is disabled under reduced motion. The existing package lock, account APIs, cookies, session logic and providers are unchanged.

## Regression evidence

The original application passed the server fields test. Three tests failed on the 40 px provider buttons, missing resend autofill hint and inaccessible goal choices. The first revision also failed a new 320 × 844 geometry check. Tighter mobile spacing cleared the bottom bar without shrinking controls. All five [account journeys](../../tests/e2e/journeys/19-access.spec.ts) now pass, including the pending recovery guard. Existing end-to-end coverage exercises real local registration, outbox verification, sign-in, profile creation, redirects and session restoration.

## Production measurements

The control is the Phase 11.1 image built from the same application source as V2 `ecb0854`. The candidate is V2 `d7a6927` (image config `249eb3485016`). Builds preceded commits. The tables use the measured source revision rather than the benchmark runner's checkout HEAD.

Use Node 24 on Windows, Playwright Chromium 156, Docker, MongoDB 7 and Redis 7. Follow the [local stack setup](../../scripts/bench/README.md), pointing the fixture at `mongodb://127.0.0.1:37110/fitpro-bench-test` with disposable secrets shared with the container and mock providers. For each image run `node --import tsx tests/bench/access.ts` followed by `pwsh -File scripts/bench/lab.ps1 -Lighthouse <local-lighthouse-bin>` with Lighthouse 13.9.1 and the same browser. Archive coverage/access and coverage/frontend.json between runs. Use the candidate harness for both builds.

The original pre-edit baseline was repeated because the first image counter missed optimized URLs. The comparison uses the corrected harness on both images. Six routes, two widths, 844 px high, light mode, one warm-up and five fresh contexts per cell in each of two rounds. Time includes navigation through load and the first visible field. Resources are counted after a further 900 ms, including prefetch. The reset path uses a synthetic token without submitting it. The dynamic verification result is covered by behavior and layout checks, outside the timing table. Mobile Lighthouse alternates three audits each of welcome and login. Round one measured the original then the candidate. Round two reversed the order. Trials 6–10 for routes and 4–6 for audits belong to round two. Numbers are pooled medians with observed ranges where they vary. [Route observations](phase-11-2-routes.csv) and [mobile audits](phase-11-2-lab.csv) contain no account data.

| Route | Width | Before ms | After ms | Decoded JS B | Encoded CSS B | Illustration B |
|---|---:|---:|---:|---:|---:|---:|
| login | 390 | 156 (149–173) | 161 (148–174) | 851549 → 851508 | 23490 → 24288 | 0 → 0 |
| register | 390 | 156 (146–162) | 158 (152–176) | 839360 → 839591 | 23490 → 24288 | 0 → 0 |
| forgot-password | 390 | 138 (127–176) | 136 (124–157) | 792209 → 791961 | 23490 → 24288 | 0 → 0 |
| verify-email | 390 | 136 (129–160) | 135 (132–148) | 792381 → 792185 | 23490 → 24288 | 0 → 0 |
| reset-password/example | 390 | 142 (134–152) | 142 (130–185) | 794876 → 794660 | 23490 → 24288 | 0 → 0 |
| onboarding | 390 | 169 (158–183) | 172 (161–280) | 959937 → 820778 | 21194 → 22004 | 0 → 0 |
| login | 1280 | 156 (151–236) | 160 (151–185) | 851549 → 851508 | 23490 → 24288 | 35056 → 35056 |
| register | 1280 | 157 (146–240) | 159 (151–177) | 839360 → 839591 | 23490 → 24288 | 35056 → 35056 |
| forgot-password | 1280 | 137 (128–220) | 133 (129–142) | 792209 → 791961 | 23490 → 24288 | 0 → 0 |
| verify-email | 1280 | 139 (133–237) | 134 (130–147) | 792381 → 792185 | 23490 → 24288 | 0 → 0 |
| reset-password/example | 1280 | 145 (142–244) | 142 (137–151) | 794876 → 794660 | 23490 → 24288 | 0 → 0 |
| onboarding | 1280 | 169 (158–283) | 166 (157–221) | 992874 → 853715 | 21194 → 22004 | 0 → 0 |

| Mobile audit | Version | LCP ms | TBT ms | CLS | Performance | Accessibility | Script transfer B |
|---|---|---:|---:|---:|---:|---:|---:|
| /?welcome=1 | Before | 1738 (1664–2497) | 116 (74–165) | 0.00481 | 0.98 (0.96–0.99) | 1 | 265531 |
| /?welcome=1 | After | 1740 (1736–2562) | 110 (71–162) | 0.00481 | 0.99 (0.95–0.99) | 1 | 265549 |
| /login | Before | 912 (910–914) | 140 (115–209) | 0.00153 | 0.99 (0.97–0.99) | 1 | 300014 |
| /login | After | 912 (911–913) | 157 (140–194) | 0.00153 | 0.98 (0.97–0.99) | 1 | 300061 |

## Interpretation

- The first pair exceeded the 20 ms blocking-time allowance on login (+22 ms) and welcome (+21.5 ms). We repeated in reverse order. Pooled medians put login at +17 ms and welcome at −6 ms. Login performance moved from 99 to 98 out of 100. Layout shifts stayed unchanged. Keep monitoring blocking time.
- The first pass showed slower mobile readiness on login, forgot-password and onboarding. Across both rounds median readiness changed by at most 5 ms on any measured screen. Individual measurements varied, including a 280 ms mobile onboarding observation. These are lab timings only.
- Mobile onboarding loaded 139,159 fewer decoded JavaScript bytes (14.5%) after replacing its animation wrapper with CSS. Desktop showed the same byte reduction. Registration added 231 decoded JS bytes. Encoded CSS increased by 798 bytes on the public forms and 810 bytes on onboarding. The existing desktop illustration used 35,056 bytes in both builds and stayed unloaded at 390 px.

## Validation and limits

Lint, TypeScript, web and worker builds, non-root production image smoke, Git whitespace checks and npm audit passed. No known vulnerabilities were reported. 437 application tests in 69 files, six benchmark tests and 55 browser journeys passed with no failures or skips. All-source coverage measured 52.91% statements, 41.97% branches, 40.19% functions and 53.70% lines. The five focused journeys also passed separately on the production image.

Local Chromium checks covered 320, 390, 740, 741, 768, 989, 990 and 1280 px with a short landscape viewport, both themes and synthetic data. Visual captures stay local. No live OAuth provider, real email delivery, physical phone, assistive technology or field performance testing. Revert `d7a6927` on V2 to roll back the UI and its tests. No database migration or production changes.
