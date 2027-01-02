# Phase 11.0–11.1 · Public landing page

The [Phase 10 pilot](phase-10.md) keeps the public headline, example totals, hero artwork and link destinations. The two tracking cards now sit beside one another above 740 px, with a single full-width coach action below. Smaller screens present the same articles in reading order. The [source notices](landing-notices.md) describe the local Magic UI and React Bits adaptations. No package or lockfile changes.

## Observed failures and decisions

- The first two browser tests failed on the unmodified application. With scripts disabled, the streaming fallback left the main content hidden, including the registration link. Returning the synchronous home component directly restored the server response. The new grid contract was also absent.
- At 320 px, guest navigation extended to 325 px after hydration. At 350 px and below the existing labelled home icon now stands alone. Both sides of the breakpoint are covered. Authenticated navigation keeps its existing rules.
- The coach light is a fixed radial layer with a short opacity transition on hover-capable fine pointers. Touch and reduced motion retain the illustration and link. No browser event listener or animation loop is shipped. The dark theme changes the tracking surfaces and keeps the original light hero.

## Reproduction

Use the [local benchmark prerequisites](../../scripts/bench/README.md) and [Compose stack](../../scripts/bench/compose.yml). Build the two revisions separately. Run the same candidate harness against both images in sequence with the same machine, disposable secrets shared between app and fixture, and no real providers. Set `BENCH_IMAGE` to the relevant tag, `MONGODB_URI_TEST` to `mongodb://127.0.0.1:37110/fitpro-bench-test` and `REDIS_URL` to `redis://127.0.0.1:16390/0`. Keep the lab on loopback. Archive each run before switching images.

1. Set `LANDING_BENCH=1` and run `node --import tsx tests/bench/frontend.ts`. Each size and route gets one excluded warm-up then five fresh Chromium contexts, 844 px tall, light theme. Readiness includes navigation through load and a visible page-specific target. Record resource sizes 900 ms later. The water write is held for 400 ms to isolate optimistic feedback. The coach fixture contains 60 conversations with 120 messages each. Screenshots force image decoding only after measurement.
2. Run `pwsh -File scripts/bench/lab.ps1 -Lighthouse <local-lighthouse-bin>` with Lighthouse 13.9.1 and Playwright Chromium 156 as CHROME_PATH. Three simulated mobile audits alternate welcome and login. Save `coverage/routes.json` and `coverage/frontend.json`. The lab script records checkout HEAD, so identify the actual image source separately when timing an uncommitted build.
3. On the candidate run `node scripts/bench/landing.mjs`. Inspect private synthetic screenshots in `coverage/landing`. The harness checks both themes on touch emulation from 320 to 1440 px including 768 × 390. Compare the same rendered coach with the light disabled, enabled and following the pointer via an injected frame-limited prototype. Rotate the order across three trials. Measure 60 mouse steps after hover settles, then 500 ms idle. This isolates movement cost, excluding initial hover and module loading. Task duration is cumulative browser work, not a single long task.
4. Keep screenshots, credentials, browser traces and raw provider logs local. Run the focused journeys against both the production stack and the standard development server. Physical devices, real assistive technology and field performance remain unverified.

## Results

V2 on Windows, Node 24, local Docker with MongoDB 7 and Redis 7. Original source `cbd0de2` (image config `e470d8b4b78d`), candidate `c011ee6` image `e5fc8e0b8189`. Images were measured before commit. The intermediate image `59a0aadab2aa` had two extra CSS module exports. No V1 or deployment changes. Use the [route trials](phase-11-routes.csv), [mobile audits](phase-11-lab.csv) and [motion trials](phase-11-motion.csv) for individual observations. Tables show medians with minimum and maximum when they differ.

| Route | Width | Before ms | After ms | Decoded JS B | Encoded CSS B |
|---|---:|---:|---:|---:|---:|
| /?welcome=1 | 390 | 215 (189–217) | 154 (145–169) | 773774 → 773768 | 22987 → 23490 |
| /login | 390 | 205 (168–224) | 163 (156–174) | 851555 → 851549 | 22987 → 23490 |
| /dashboard | 390 | 334 (243–343) | 237 (226–254) | 1083510 (1083510–1120015) → 1120009 (1083504–1120009) | 21181 → 21194 |
| /coach | 390 | 267 (255–297) | 230 (224–251) | 1083510 → 1083504 | 21181 → 21194 |
| /water | 390 | 272 (226–331) | 217 (202–240) | 1083510 → 1083504 | 21181 → 21194 |
| /?welcome=1 | 1280 | 202 (169–222) | 161 (154–176) | 773774 → 773768 | 22987 → 23490 |
| /login | 1280 | 184 (165–231) | 157 (146–171) | 851555 → 851549 | 22987 → 23490 |
| /dashboard | 1280 | 325 (218–382) | 268 (231–322) | 1225558 → 1225552 | 21181 → 21194 |
| /coach | 1280 | 268 (229–462) | 247 (233–259) | 1225558 → 1225552 | 21181 → 21194 |
| /water | 1280 | 257 (209–270) | 214 (209–247) | 1225558 → 1225552 | 21181 → 21194 |

| Route | Build | LCP ms | Blocking ms | CLS | Performance | Accessibility | Script transfer B |
|---|---|---:|---:|---:|---:|---:|---:|
| /?welcome=1 | Original | 1737 (1660–1742) | 103 (96–117) | 0.00481 | 0.99 | 1 | 265532 |
| /?welcome=1 | Intermediate | 1739 (1737–1740) | 109 (73–135) | 0.00481 | 0.99 | 1 | 265562 |
| /?welcome=1 | Control repeat | 1742 (1666–1776) | 89 (89–180) | 0.00481 (0–0.00481) | 0.99 (0.97–0.99) | 1 | 265532 |
| /?welcome=1 | Final | 1736 (1735–1738) | 104 (73–141) | 0.00481 | 0.99 (0.98–0.99) | 1 | 265531 |
| /login | Original | 913 (912–913) | 164 (128–199) | 0.00153 | 0.98 (0.97–0.99) | 1 | 300015 |
| /login | Intermediate | 914 (913–915) | 199 (115–210) | 0.00153 | 0.97 (0.97–0.99) | 1 | 300045 |
| /login | Control repeat | 914 (912–918) | 195 (93–215) | 0.00153 | 0.97 (0.96–0.99) | 1 | 300015 |
| /login | Final | 911 (911–912) | 132 (122–227) | 0.00153 | 0.99 (0.96–0.99) | 1 | 300014 |

| Motion trial | Main thread ms | Idle ms | Style recalculations | Layouts |
|---|---:|---:|---:|---:|
| static | 27.21 (26.43–28.9) | 0.51 (0.48–0.55) | 0 | 0 |
| css | 26.7 (25.23–27.08) | 0.5 (0.48–0.59) | 0 | 0 |
| pointer | 43.67 (38.46–44.6) | 0.55 (0.52–0.58) | 60 | 0 |

Water feedback in milliseconds at 390 px and 1280 px respectively was 61 (55–72) → 59 (55–61) and 56 (52–60) → 57 (55–59). Both builds showed 30 coach messages and 20,428 history bytes. No recorded trial had horizontal overflow.

- Welcome readiness dropped from 215 to 154 ms on the mobile viewport. Other routes also became faster on this machine, so the change cannot be attributed solely to the grid. Mobile Lighthouse LCP remained effectively unchanged. No field speedup claim.
- Public CSS grew 503 bytes against a 3 KiB budget. The only changed JavaScript chunk went from 3,725 to 3,719 decoded bytes. The mobile dashboard median includes an existing 36,505-byte BMI page prefetch more often in the final observation window. Both builds contain the same BMI chunk. The journey covering delayed chart mounting passed.
- Initial login blocking time rose 35 ms. The matched repeat showed no consistent slowdown. Landing blocking time rose 15 ms versus the repeated control, within the 20 ms budget. Variation is substantial at three trials. Scores do not establish assistive technology compatibility.
- The CSS light incurred zero style recalculations during each settled sweep. The tracking prototype incurred 60. Keep the CSS implementation. No runtime dependency was introduced.

## Local gates and rollback

Lint, TypeScript, production web and worker builds, container smoke, Git whitespace checks and npm audit passed with zero reported vulnerabilities. 437 application tests across 69 files, six offline benchmarks and 50 development browser journeys passed with no failures or skips. The three landing journeys passed separately on production. All-source coverage was 52.98% statements, 41.99% branches, 40.16% functions and 53.77% lines. Providers were mocked.

To roll back the UI, revert `c011ee6` on V2. This also removes its landing journeys and motion experiment. The baseline harness and design study remain separate. No migration is required.
