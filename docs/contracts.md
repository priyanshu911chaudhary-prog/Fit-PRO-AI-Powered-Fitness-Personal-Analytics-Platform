# API and data guide

This index covers the engineering changes. Route implementations and their validators define the complete schemas. For protected routes use the existing authenticated client. Wrapped responses include x-request-id. Normal envelopes include success, statusCode, message and data. The health routes and streaming events have dedicated formats.

| Area | Contract and behavior |
|---|---|
| Auth | [Session controls and migration](engineering/authentication.md) and [handlers](../src/app/api/auth). Refresh rotation, logout and revocation preserve compatible legacy sessions. Keep cookies and tokens out of logs. |
| Dashboard | [GET /api/dashboard/stats](../src/app/api/dashboard/stats/route.ts) returns owner-scoped metrics, activity and chart history. The dashboard cache key includes owner, namespace version, timezone and local day. Default TTL is 30 s. Concurrent misses can share a loader within a process. |
| Journal | [Water](../src/app/api/water), [meals](../src/app/api/meal) and [workouts](../src/app/api/workout) store user-owned entries. A POST can create a pending activity event in the same document. The server owns totals. Check persisted state before retrying ambiguous writes. |
| Coach | [Streaming, JSON, history and weekly goal contracts](ai-coach.md). Session identity controls retrieval. A pending proposal does not change the active goal. |
| Operations | [Probe response codes](operations.md), [admin queue status and replay](engineering/queues.md). Admin key reads and current-role replay have different authorization rules. |

## Persistence and recovery

The [Mongoose models](../src/models) describe stored fields and indexes. Users own profiles and journal records. Initial BMI upsert uses a stable profile identity. Date-bounded workout queries compute streaks. Conversation documents embed ordered messages. Weekly goals are unique by owner and week. Outboxes record work that must survive Redis loss. Recovery leases and conditional updates protect against competing consumers. Review the [query plans](engineering/phase-2.md), [queue design](engineering/queues.md) and [security boundaries](engineering/authentication.md) before schema or index changes.
