# Phase 9 · Notification intelligence and email experience

V2 starts at fde928c. Keep V1, session keys, deployment configuration and production data untouched. No new provider, tracking pixel, paid model call or automatic activity write.

## Implementation order and acceptance criteria

1. Write failing tests against the current notification routes, rule selection, outbox and renderer. Measure selection diversity, inbox visibility and duplicate delivery on local fixtures before and after.
2. Use a shared owner and visibility filter for the list, counts, individual actions and read-all. External-only records stay private even after the inbox is re-enabled. Add snooze and dismissal to the bell. Treat a recent dismissal as a signal to favor a different eligible category.
3. Rotate eligible daily prompts using recent history. Keep quotas, local time and quiet hours. Recheck today's journal before dispatching a delayed nudge. Allow users to select one preferred external channel while preserving existing defaults.
4. Offer a separate Monday email opt-in at the configured local check-in time. Use the previous complete week from the weekly journal, skip empty logs, respect category choices and use the daily slot. Preserve signed unsubscribe and verify revocation at delivery.
5. Claim due outbox work atomically, recover abandoned leases, cap retries and avoid retrying terminal outcomes. Track explicit actions in the existing user-scoped data. Provider acceptance followed by a crash can still cause duplicate delivery.
6. Improve HTML and text emails with clear actions and accessible links. Preserve escaped content, verification and recovery flows. Extend the profile journey and run lint, type checks, unit, component, API, integration, offline benchmarks, production builds, Chromium journeys and diff checks before pushing.

## Rollout

Use isolated MongoDB and Redis with mocked delivery. Review a staging mailbox before enabling real delivery. No historical opt-in or backfill. Keep V1 as the reference. Disable new sends and drain workers before rollback. A V1 reader does not understand V2 visibility fields, so keep the V2 privacy filter when rolling back a live database.

## Phase 9 validation

The comparison uses V1 fde928c and V2 b39944a on redesign/visual-v2. Tests failed first for the muted inbox, repeated category, delivery race, missing recap and HTML layout. An additional outage test demonstrated that the original scheduler advanced the due date before Redis acknowledged the job.

| Fixture per trial | V1 | V2 |
|---|---:|---:|
| Mock email calls for eight simultaneous delivery attempts on one record | 8 | 1 |
| Unread items returned with the inbox disabled, two records seeded | 2 | 0 |
| Distinct topics over nine selections with all three eligible | 1 | 3 |

All three paired runs gave the same counts. These measure behavior under synthetic conditions. They provide no estimate of retention, live provider acceptance or production latency. The local runner used Windows, Node 24.14.0, MongoDB 7.0.45 and Redis 7.4.11 in disposable containers. No external model calls or live messages. With one serial Vitest runner, total fixture suite times including imports were 5.94, 3.47 and 3.51 seconds for V1 and 3.85, 4.11 and 3.63 seconds for V2. The V1 assertions stop early, so timing comparisons would be misleading.

### Reproduction

1. Use the [test setup](../../scripts/bench/README.md) with a dedicated local test database, Redis namespace, disposable credentials and mock delivery.
2. Use V2 tests for both revisions. For the comparison, extract only the V1 src directory with `git archive fde928c src` into a scratch directory. In a copy of vitest.config.mts at the project root, change the @ alias to that extracted src directory. Keep all test and mock paths on V2.
3. Run the following command with the V1 alias configuration and then with the regular configuration. Repeat three times. Expect the three V2 regression assertions to fail on V1.

```sh
npx vitest run tests/unit/notification-rules.test.ts tests/api/notifications-api.test.ts tests/integration/notification-worker.test.ts -t 'rotates eligible|honors inbox|delivers only once' --reporter=verbose
```

### Release checks

- Passed ESLint with zero warnings, TypeScript, npm audit at the low threshold, six offline benchmark suites, the production web, catalog and worker builds and Git whitespace checks.
- Passed 238 unit, 91 API, 98 integration and 10 component tests. Full-source V8 coverage measured 53.01% statements, 42.01% branches, 40.25% functions and 53.79% lines.
- The initial Chromium run timed out on 11 network-idle waits. Replaced these waits with reliance on the UI assertions and control readiness. All 47 journeys passed in a single rerun, including the bell and recap settings. Total 484 tests, zero failures or skips in the final suites.
- Checked synthetic verification, reset and weekly templates at 360 and 800 CSS pixels in offline Chromium. No horizontal overflow. Actual inbox rendering, delivery rate, VAPID configuration and user engagement are unverified.

### Behavior and limitations

The scheduler uses one daily slot. A nonempty Monday recap takes precedence when enabled, even if daily prompts are off. The report uses the previous local Monday through Sunday, enabled categories and current targets. It is email-only. Email opt-out also clears the recap preference. A user who enables both external channels can select one for ordinary prompts and achievements. Snooze hides an item for 30 minutes. If still eligible, it can return on the next refresh. Snoozing does not recall a message already sent.

The selector examines up to seven recent nudges from the past seven days. It deprioritizes dismissed categories, keeps the original order for ties and rechecks external prompts against current logs. Reconciliation uses five-minute leases and up to five recorded attempts. The one-hour scheduler cutoff and quiet hours can skip a recap. Multiple application replicas need matching indexes. Deploy readers and workers together after staging verification. No database purge or session reset is required.
