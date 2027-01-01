# Production operations and recovery

## Health contracts

| GET | Success | Failure | Use |
|---|---|---|---|
| `/api/health/live` | 200, status alive | HTTP process unreachable | Process liveness without database access |
| `/api/health/ready` | 200 healthy or 200 degraded when Redis fails | 503 unhealthy when MongoDB fails | Render and Compose readiness |
| `/api/health` | Existing service states, timestamp and uptime | 503 when MongoDB appears disconnected | Legacy connection summary. A paused socket can look connected |
| `/api/admin/queues` | Existing counts plus workerHeartbeat | Requires admin session or configured admin key. Dependency failures can prevent inspection | Backlog and fleet status |

The new public endpoints return a status only and disable caching. Readiness actively pings MongoDB and Redis concurrently. A 1.2 s application deadline limits waiting per dependency after handler entry. The MongoDB command has an additional 1.1 s timeout. Connection establishment and Redis operations can continue under their own driver limits. Concurrent callers in the same process share pending probes. Redis degradation keeps database-backed operations available, but queue dispatch, caching and some protected operations may fail. Do not point a restart loop at readiness.

## Triage

1. Check live, ready and the platform logs. When only MongoDB fails, verify network policy, connection limits and server availability before restarting. A cold start may take longer than one probe. When only Redis fails, inspect connection errors, memory and queue recovery after reconnect.
2. Read the admin queue response over a trusted connection. Record counts, oldest overdue age and whether the counts are growing. Avoid sharing the response or admin key. A worker with running consumers, ready producer connections and a connected database writes one expiring Redis key every 10 seconds. Recent means at least one worker signaled within 35 seconds. Missing may also indicate eviction or startup. Unknown means the heartbeat read could not complete. A full Redis outage may instead fail queue inspection.
3. Investigate a missing heartbeat on two consecutive checks 35 seconds apart or due work growing across two five-minute sweeps. These are suggested starting points. Check process health, scheduler registration, failed jobs and outbox leases. A heartbeat does not establish per-job progress. See [queue recovery](engineering/queues.md) before replaying failed work. Reconcile delivery receipts before external retries.
4. For a planned stop, stop routing new requests and allow traffic to drain. Send SIGTERM. The worker stops scheduling heartbeats, closes consumers and disconnects queues, Redis and MongoDB with a 10 s shutdown guard. The Render parent forwards signals to both children and enforces a 12 s guard. Long streams or jobs may be interrupted. Compose can operate the worker separately. Keep a worker available when possible and check pending work after restart.
5. Roll back by restoring the previous image and pointing the platform probe back to `/api/health` before switching. Existing rows and queue payloads remain compatible. The pulse expires without cleanup.

## Reading the logs

Use structured server logs at info level. Restrict sink access and retention. Investigate an individual wrapped request with the returned x-request-id. Async request context carries it into nested logs. User input, credentials, free-form error details, recipient addresses, cache keys and dynamic IDs must stay out of messages. Only selected scalar metadata fields pass the Pino formatter. Keep message strings constant. This boundary does not govern framework output, provider consoles or infrastructure logs.

- Group `api.request` by method, route template, status and outcome. Compute latency percentiles from durationMs. For SSE the handler returns before streaming completes.
- `dependency.probe` measures database and cache checks. `db.batch` measures successful initial dashboard reads together, including helper work. It is not a server execution plan.
- For `cache.lookup`, divide hits by hits plus misses plus joined requests. Joined callers share the loader. Misses include read failures. Watch cache failure warnings alongside the ratio.
- `job.completed` records wait and processing time. Compare failed jobs with outbox age. A delayed schedule can increase wait time.
- `ai.stream` measures the answer stream from the first generation attempt through consumption after opening. firstChunkMs includes retries until a usable provider chunk. The latest supplied input, output and total counts are cumulative provider metadata. Missing fields mean unavailable. Direct answers, pre-opening failures, other AI features and previous failed attempts are outside token accounting. Avoid inferring cost.

The current deployment has no external tracing collector, alert delivery service or historical dashboard. Start with provider log filters and external probe checks. Consider tracing when cross-process debugging justifies the collector and retention costs.

## Backup and restore

- Agree on recovery objectives and retention before rollout. Verify actual backup coverage, encryption, restore permissions and point-in-time support with the database owner. Keep key material in a separate approved secret store. Maintain access to any keys required for encrypted outbox payloads. Never commit backups or secrets.
- Prefer a consistent managed snapshot. For logical backup, quiesce writes and workers or use a supported consistent backup method. Record the snapshot time, database version, namespace, index definitions, counts and application release. Restrict and encrypt exported archives. Verify integrity before restore.
- Restore into a separate isolated database with compatible tooling, no live integrations, a fresh Redis namespace and outbound jobs disabled. Validate record counts, indexes, sampled ownership relationships, journal totals, active goals and pending outbox ages. Reconcile post-snapshot writes, session revocations, pending jobs and delivery receipts before allowing access. Restoring old sessions may require forced reauthentication.
- Obtain approval before production cutover. Keep the previous database intact. Move traffic only after probes and authenticated reads pass. Rebuild projections, re-register schedules and resume workers with monitoring. If validation fails, keep writes stopped and reconcile divergent data before moving back.
- Run `pwsh -NoProfile -File scripts/bench/restore.ps1` locally with Docker. The script creates a network-isolated MongoDB with ephemeral data and verifies 100 synthetic records and a unique index in a second namespace. This exercises tooling only. Run a separate authorized staging recovery drill before claiming production recovery objectives.
