# Phase 10 · Fit-PRO visual system and redesign plan

**Planning baseline** — [V2 cbd0de2](https://github.com/priyanshu911chaudhary-prog/Fit-PRO-AI-Powered-Fitness-Personal-Analytics-Platform/tree/cbd0de2) on `redesign/visual-v2`. V1 stays at `fitpro-v1-production-ready` (fde928c). [Open the visual study](phase-10-preview.html) locally with its surrounding repository intact. Toggle the theme and resize the window. The examples use existing artwork and synthetic totals. The study contains no JavaScript, application imports, third-party component code or data writes.

## Recommendation

Keep Fit-PRO recognizable as a training journal. Use the existing athlete artwork, a tighter blue and warm accent palette, and one clearly visible next action per task. Let the public page show personality. Prioritize legibility, speed and stable controls during logging. The proposed direction is reversible and ready for visual review. Phase 10 changes documentation only.

Start with **the section below the public hero**. Recompose its two tracking articles and coach article using the Magic UI Bento Grid pattern. Trial a React Bits SpotlightCard treatment only on the coach illustration. This tests both libraries without touching sign-in, the authenticated shell or the first meaningful headline. Keep the static grid if the effect costs too much.

### What stays fixed

- Routes, URL parameters and deep links, server/client boundaries, authorization, session renewal, OAuth, cache keys, query timing, mutations, analytics calculations, worker scheduling and email delivery.
- Existing actions, labels that identify them, keyboard behavior, loading/errors, confirmation steps, pending states, rollback and undo. No new logging shortcuts that bypass confirmation.
- No new design framework, global animation provider, chart engine, font request or remote art dependency. No Render, AWS, paid provider, database or production configuration changes.
- Keep V1 available for historical comparisons. Restore individual presentation commits on V2 if necessary. V1 predates the Phase 9 inbox privacy fields and is unsuitable as a drop-in rollback against live V2 data.

## Audit of the current frontend

| Evidence in V2 | Design consequence |
|---|---|
| [Root layout](../../src/app/layout.tsx) supplies the skip target, header fallback, providers and viewport behavior. [Providers](../../src/components/providers.tsx) owns theme, React Query, auth and toast lifetimes. | Keep these boundaries and their mount order. Never remount the whole page on theme or route changes to play an animation. |
| [Global CSS](../../src/app/globals.css) maps Tailwind 4 variables to light and dark palettes. [Home CSS](../../src/features/home/components/product-showcase.module.css) has independent, hard-coded art colors. Workout, meal, BMI, coach and the notification bell use emerald accents in a blue shell. | Map by semantic role. Move one feature at a time. Audit charts and success states separately from primary actions. Avoid a global color replacement. |
| [Local primitives](../../src/components/ui) include 15 files. [components.json](../../components.json) uses shadcn base-nova, Base UI, Lucide and an empty registry map. The default button is 40 px high and smaller icon variants exist. | Reuse the existing Button, Sheet, Dialog, Tabs, Select, DropdownMenu, Skeleton and toast APIs. Add size variants for frequent touch actions without changing every control at once. |
| [Navbar](../../src/components/navbar.tsx) exposes five primary destinations and four secondary ones. Its CSS reserves a 13 rem desktop rail from 990 px and a safe-area-aware bottom bar below it. The coach uses viewport-height math. | Keep breakpoint, rail width, header height, five tabs, active route, drawer, install control and notification access. Test 989/990 px, landscape and an open soft keyboard. |
| Eight page fallbacks use the same 24 rem near-black pulsing rectangle in dashboard, coach, water, workout, meal, BMI, profile and plans. Global CSS hides all scrollbars. The BMI height buttons lack individual accessible names. | First consistency fixes should be themed, shape-matched loading states, discoverable scrolling in tables/chat, and named height steppers. Treat visible focus and readable errors as required states. |
| [Dashboard](../../src/features/dashboard/components/dashboard-page-content.tsx) composes greeting, quick actions, weekly review, biometrics and history. [Chat](../../src/features/coach/components/coach-page-content.tsx) and the journal flows have working behavior and dedicated hooks. | Change spacing and presentation inside existing owners. Preserve prop contracts. Keep the current chart deferral, accessible data table, message history position and optimistic feedback. |
| [Phase 6 evidence](phase-6.md) and archived mobile screenshots show a tall illustrated greeting, two activity cards, water shortcuts, large solid chat bubbles and a simple login form. The Phase 9 bell adds more actions. | Compact the greeting before shrinking controls. Calm long transcripts, keep the composer clear and give bell actions room. The archived images are historical references. Capture V2 screenshots again before any product change. |

### Hidden regression risks

The [frontend harness](../../tests/bench/frontend.ts) uses `[role=log] .rounded-2xl` for chat readiness and counts, `.journal-dashboard` for dashboard readiness, and a filename substring for login image bytes. [Journey 17](../../tests/e2e/journeys/17-frontend.spec.ts) finds the chart through wrapper classes. CSS changes could break, or artificially improve, measurements. Before changing shapes, add durable identifiers to the same rendered elements and compare old and new counts on identical markup. Require a populated fixture, successful calls and the expected final values. Keep renderer-specific checks where they prove actual chart mounting.

The harness still waits for network inactivity. Phase 9 had 11 browser timeouts at such waits. Preserve the historical method as a reference and introduce a separately labeled measurement based on explicit ready signals plus the same bounded resource window for both builds. Do not compare two different windows or treat a skeleton as ready.

## Visual specification for review

### Color and hierarchy

Use the current semantic variables. These are proposed endpoints for the study. Test the grid with scoped variables before editing the shared theme. Each pair below is light / dark.

| Role | Colors | Use |
|---|---|---|
| Page | `#F3F6FB` / `#10182E` | A quiet background behind long forms and logs |
| Surface | `#FFFFFF` / `#172443` | Cards, forms and readable chat surfaces |
| Primary text | `#172442` / `#F0F4FF` | Titles, values, body text |
| Secondary text | `#52617C` / `#BAC8E6` | Units, supporting copy and timestamps |
| Action and its label | `#2749BE` with white / `#AEC5FF` with `#172442` | Primary button or active navigation |
| Focus | `#4769D5` / `#99BAFF` | 2 px outline, 3 px offset. Add a contrasting inner edge on strong surfaces |
| Hero highlight | `#FFA889` with `#172442` in both modes | One principal action against deep navy. Never use coral alone for errors |
| Training, food, water | `#DFEAFF`, `#FFEADF`, `#D8EDFC` / `#253C69`, `#493134`, `#173B57` | Mild category backgrounds paired with a label and icon |

Calculated contrast for the proposed solid colors is 15.36 and 13.94 to one for body text on the card, 7.55 and 8.94 to one for action labels and 8.20 to one for the coral button. These calculations exclude overlays, disabled states and images. Verify each actual state in the browser. Keep error, warning, success and chart colors distinct. Use text, symbols or line styles as redundant cues.

### Type, spacing and interaction

- Keep the current local system stack. Use tabular numerals for measurements, right-align comparable columns, keep units next to values and preserve current precision. Use 16/24 px body and inputs, 14/20 secondary, 12/16 for short captions, 22/28 section headings, 28–40 px page titles and 40–72 px public headline. Let long names wrap. Avoid clipping at 200% text zoom.
- Use 4, 8, 12, 16, 24, 32 and 48 px spacing. Start at 16 px phone gutters, 24 px tablet and 32 px desktop. Keep 12–16 px card gaps. Use a 12 px control radius, 16 px working surface, 20 px promotional tile and a pill only for compact status. Shadows belong mainly on menus and dialogs.
- Aim for 44 × 44 CSS px on frequent actions, including water, password reveal, notification controls, BMI steppers and set removal. Keep the existing 44 px mobile nav minimum. Check names, focus return, Escape, tab order, pressed states and screen-reader feedback. Never put a working button inside a clickable card link.
- Use 120–180 ms color or opacity feedback, up to 220 ms for a drawer. Restrict translation to a few pixels. Keep layout dimensions stable. The existing reduced-motion CSS cannot stop a JavaScript animation loop. Check the media query before attaching listeners, react to changes, cancel scheduled frames on unmount and give keyboard/touch users complete static content.
- For each reusable component, document idle, hover, focus, pressed, disabled, busy, empty, error and success examples where applicable. Use a short inline error and existing retry action. Keep typed input after a rejected request. Never animate a stale total or display a fabricated zero while loading.

## Selecting library components

| Candidate | Where and how to use it | Boundary and fallback |
|---|---|---|
| [Magic UI Bento Grid](https://magicui.design/docs/components/bento-grid) | First pilot in the landing page feature section. Adapt its grid composition as a local server-renderable layout. | The [registry item](https://magicui.design/r/bento-grid.json) requests Radix icons and a button. Use Lucide and existing links. Avoid overwriting the Base UI button or importing the demo. CSS grid remains the fallback. |
| [React Bits SpotlightCard](https://reactbits.dev/components/spotlight-card) | One optional pointer highlight behind the coach illustration. Keep the real copy and CTA in server-rendered children. | The [TS/Tailwind source](https://raw.githubusercontent.com/DavidHDev/react-bits/main/src/ts-tailwind/Components/SpotlightCard/SpotlightCard.tsx) is client-side. First test the CSS hover version shown in the study. For pointer tracking isolate a tiny wrapper, use scoped CSS properties and at most one update per animation frame. No pointer listeners on touch, reduced motion or hidden cards. |
| [Magic UI Number Ticker](https://magicui.design/docs/components/number-ticker) | Optional later experiment on explicitly labeled sample data below the fold only. | The [registry](https://magicui.design/r/number-ticker.json) uses motion/react. Defer it unless a measured benefit justifies an adaptation. Static final values must remain accessible. Never roll through health readings, live totals, ranks or pending writes. |
| [React Bits Blur Text](https://reactbits.dev/text-animations/blur-text) | Keep out of launch scope. | A delayed headline interferes with reading and first paint. Keep the heading and links readable from the first HTML response. |
| Existing shadcn/Base UI, Lucide, Sonner | Use for forms, icons, overlays, accessible feedback and the notification menu. | Keep focus management and portal behavior. Avoid a parallel set of interactive primitives. |
| Existing Framer Motion and Recharts | Keep motion local to onboarding where already used. Keep deferred chart modules and the measurements table. | Do not add a second animation runtime or import charts from the shared shell. [Reduced motion guidance](https://motion.dev/docs/react-use-reduced-motion) applies to any new animated island. |

**Intake procedure.** At implementation time inspect the exact upstream file and transitive imports. Record component name, pinned revision, URL, notices and local modifications. Check [React Bits terms](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), which include the Commons Clause, and the [Magic UI repository](https://github.com/magicuidesign/magicui) for the chosen free component. Preserve required notices and exclude paid examples. If provenance is unclear, implement the visual idea with local CSS. Review the generated diff before accepting any registry change. No remote scripts, bulk imports, unsafe HTML, extra icon family, autoplay, WebGL background or new registry-wide configuration.

## Screen-by-screen implementation sequence

Each row is a reviewable slice, with a failing test for any confirmed defect written before its fix. Take paired screenshots and measurements before the first style change in each slice. Keep the same feature hooks and provider tree throughout. Stop at the pilot for a visual comparison before extending its styling.

| Slice and paths | Proposed change | Required proof |
|---|---|---|
| 0 · Test foundation in [tests/bench](../../tests/bench/frontend.ts) and [journeys](../../tests/e2e/journeys) | Separate presentation selectors from behavior assertions. Add stable region or message identifiers only where semantic locators cannot distinguish items. Store baselines by commit, fixture, viewport and theme. | Same 30 visible messages, same image candidates and intact chart mount assertions on unchanged V2. Record isolated V2 production metrics. |
| 1 · Public home `/` in [home-page-content](../../src/features/home/components/home-page-content.tsx) and its CSS module | Keep hero text, sample label, dimensions, artwork and links unchanged. At `#inside-fitpro` place workout and nutrition alongside each other, coach spanning both columns. Stack at 740 px and below. Scope tracking card rules so the coach layout is independent. | Registration links, sign-in footer, anchor navigation, natural reading order, no hidden CTA and no horizontal overflow. Compare current, static grid and grid with spotlight. |
| 2 · Foundation and shell | Promote only proven variables to globals. Align PageHeading, Card, Input, Button, loading surfaces, focus and status styles. Give the five tabs clear active states. Show secondary destinations in the menu. | Skip link, drawer focus trap and return, Escape, theme persistence, back/forward, active link, notification badge, install control, sign-out and safe areas. No duplicate nav in the accessibility tree. |
| 3 · `/login`, `/register`, `/forgot-password`, `/reset-password/[token]`, `/verify-email`, `/verify-email/[token]`, `/onboarding` | Use a consistent form width, stable inline feedback and a clear primary action. Keep the existing desktop illustration sizing. Keep onboarding progress visible with a static reduced-motion path. | Login and registration forms present in server HTML, password reveal by keyboard, autofill, OAuth, redirects, reset and verification failures, pending submit guard and onboarding state across steps. |
| 4 · `/dashboard` | Shorten the illustrated greeting on phones. Preserve profile-specific artwork, streak, Workout, Meal, +250/+500 ml and Ask AI Coach. Keep the weekly review above measurements and recent activity. Use label, number, unit, goal and progress consistently. | Check loading, unavailable stats, retries, long names, quick add pending and rollback. Preserve week switch, dated links, explicit approval of coach changes and offscreen chart deferral. |
| 5 · `/water`, `/meal`, `/workout` | Reuse the quick-action visual pattern. Keep amounts and units beside controls, catalog search near the top and delete actions distinct from add. Keep history reachable when content grows. | Verify empty, loading, error, stale and saved states, undo, optimistic rollback, retry, date navigation, repeated sets, portions, totals and keyboard submission. Assert the exact persisted result before reporting success. |
| 6 · `/coach`, `/plans` | Soften long solid chat bubbles. Increase line spacing and limit prose width. Keep messages, references, plan actions and composer distinct. Give saved plans a compact summary with accessible detail. | Preserve 20-thread pagination, latest 30 messages, older-history scroll anchor, stream cancellation, manual scroll during streaming, live region behavior, deep-linked prompts, refusal and offline states. Confirm no overlay covers input or safety copy. |
| 7 · `/bmi`, `/leaderboard` | Name the height steppers. Use readable axes, units, legends and a persistent table alternative. Align rank and score columns. Make horizontal scroll visible inside bounded regions. | Keyboard data access, metric switching, no offscreen Recharts on mobile, user eligibility and privacy, long names, empty leaderboard and current-user highlight independent of color. |
| 8 · `/profile` and the global notification bell | Organize account, preferences and delivery options. Use labeled toggles, a visible save state, and space for the Phase 9 action row. Keep the bell menu usable at 320 px. | Save and reload, mute, snooze, dismiss, mark read, timezone, quiet hours, separate Monday opt-in, channel choice, push unsupported or denied, unsubscribe and keyboard focus. Keep verification and password recovery independent. |
| 9 · Final review | Remove experiments that missed their budgets. Audit every changed route, error boundary, drawer and dialog in both themes. Save screenshots and benchmark deltas with commit IDs. | Full suite, review of loading states and long content, no unexpected dependency changes, approved visual differences and green CI on the exact final commit. |

### Pilot decision experiment

1. **A — reference.** Freeze the implementation baseline at cbd0de2. Capture the landing route, including the second section after scrolling. Use identical V2 fixtures and a production build. Record DOM order, CSS and JS resource sizes, entry route timing, layout shifts and the header links.
2. **B — static.** Keep `HomePageContent` a Server Component. Implement the grid in the existing module, with explicit image dimensions, a dedicated class per article type and a real Link inside the coach section. Never place an overlay over a hit target. Preserve the header and all content before the feature grid.
3. **C — enhanced.** Compare a CSS-only hover glow with an isolated client wrapper based on SpotlightCard. Keep the static content as children. Load pointer behavior only near the section for capable pointers. Use pointer-events none for decoration. Stop work immediately on leave or unmount. No effect JS in layout, providers, authentication or dashboard.
4. **Pick the smallest version that meets the brief.** Review mobile stills and a keyboard walkthrough first. Trace pointer movement, idle time and route changes. If the extra effect harms readability, causes work while idle or misses a budget, choose B. Do not force library adoption to meet a component count.

## Performance and verification contract

### Reference measurements

The [Phase 6 report](phase-6.md) and [raw trials](phase-6.csv) measured a prior revision. They show what to protect. They are **not current V2 numbers**. The [Phase 9 validation](phase-9.md) recorded 437 Vitest cases and 47 Chromium journeys. This planning phase did not repeat those application tests.

| Historical signal | Phase 6 final | How to protect it |
|---|---:|---|
| Lab mobile login LCP / CLS / TBT | 913 ms / 0.00153 / 23 ms | No text reveal delays, new blocking fonts, canvas or client-only form |
| Welcome LCP / TBT | 1,740 ms / 28 ms | Keep hero readable immediately. Reserve media space. Measure changes below the fold too |
| Decoded JS, login / mobile dashboard | 850,549 / 1,082,504 bytes | Compare like-for-like resource windows including prefetch. Record gzip transfer separately |
| Initial coach history / bubbles | 20,428 bytes / 30 | Same 60-thread fixture with 120 messages each. Count actual message nodes, no extra data requests |
| Water feedback, phone / desktop | 75 / 69 ms | Same simulated 400 ms write delay. Verify immediate provisional feedback and final reconciliation |

Phase 6 also recorded slower first-visible selectors on several routes. Track first usable content and task completion alongside bytes. Do not claim production Core Web Vitals, conversion gains or user satisfaction from these lab results.

### Proposed acceptance gates for Phase 11

These are initial project guardrails. Calibrate the noise floor on unchanged V2 twice before implementation. Record adjustments before seeing the candidate. A tolerance is for measurement noise. A repeatable regression still needs investigation.

| Metric | Proposed gate relative to matched V2 |
|---|---|
| Shared runtime and critical paths | No added third-party runtime, external request, font request, animation chunk or data request on login, dashboard, water or coach. No new initial JS attributable to the public effect. |
| Landing pilot | Static layout adds zero client JS. Optional deferred effect at most 5 KiB compressed, local to the feature section. At most 3 KiB additional compressed CSS. If the adaptation exceeds this, retain CSS only. |
| LCP and readiness | Investigate a median increase over 5% or 100 ms, whichever is smaller. Confirm with a second matched run. Block consistent slowdowns. Retain initial form visibility and keyboard usability. |
| Layout and responsiveness | CLS no greater than 0.05 and increase no greater than 0.01. TBT increase no greater than 20 ms. No new effect-attributable task over 50 ms or continuously active frame loop. |
| Journal and chat | Mobile water feedback median at most 100 ms and within 20 ms of the paired baseline. Same fixture history bytes within 1% and exactly 30 initial messages. No duplicate write, lost undo, changed auto-scroll or premature chart mount. |
| Accessibility and visual stability | No document overflow, overlapping controls, focus loss, hidden primary actions or new serious accessibility violations. No unreviewed screenshot differences. Target WCAG 2.2 AA, including 4.5 to 1 normal text, 3 to 1 large text and meaningful UI contrast where applicable. |

### How to run and review

1. Follow the [Phase 6 lab guide](../../scripts/bench/README.md#phase-6-frontend) with isolated MongoDB and Redis, disposable keys and mocked AI/email/push. Pin browser, Node, build mode, viewport, fixture, throttling and host. Run the performance lab separately from Vitest and Playwright development servers.
2. Keep the original 390 and 1280 × 844 cases. Add the landing page and the modified workflow to each batch. Run five cold trials per variant, alternating A and candidate with an unmeasured warmup per build. Report median, range, sample size, workload and raw observations. Measure warm navigation separately. Use the same screenshot timing in both builds.
3. For visual checks include 320, 390, 740/741, 768, 989/990, 1280 and 1440 px. Add short landscape, 200% zoom, both themes, keyboard, touch, motion off, long names and loading/error/retry states. Use a real phone for keyboard and safe-area sign-off when available. Record any emulator-only gaps.
4. Use deterministic users and dates, mock providers and fixed image sizes. Capture full pages and critical regions with animations disabled. Review motion separately with a performance trace. Keep screenshots private and synthetic. Never auto-approve a new baseline or remove failing behavior assertions to accommodate the design.
5. Before each implementation commit run the relevant focused tests, then lint, TypeScript, Vitest, six offline benchmark suites, production web and worker builds, browser journeys, npm audit and Git diff checks. Validate the Docker image when dependencies, build inputs or runtime packaging change. Check GitHub Actions on the pushed V2 SHA.
6. Record findings per slice in a table with baseline SHA, candidate SHA, route, viewport, theme, sample count, before, after, range, decision and rollback commit. For accessibility review use the [WCAG 2.2 recommendation](https://www.w3.org/TR/WCAG22/) and test keyboard operation manually. A Lighthouse score alone cannot sign off keyboard or assistive technology behavior.

## Decision and handoff

The study passed an offline Chromium layout check at 320, 360, 390, 740, 741, 768, 989, 990, 1280 and 1440 px in both themes. The check verified image loading and document/card widths. This covers the static study only. The pointer-tracking effect, production rendering, live data, actual assistive technology and app performance remain unmeasured.

**Recommended next work** — Phase 11 slice 0, followed by the public feature grid comparison. Keep changes on V2. Use separate commits for measurement changes, the grid, the optional effect and each subsequent screen group. Revert a failed slice in reverse dependency order without rewriting history. Keep the Phase 9 notification logic and the existing release tag intact.
