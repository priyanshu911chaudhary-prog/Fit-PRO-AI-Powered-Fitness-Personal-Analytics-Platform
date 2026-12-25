# System overview

```mermaid
flowchart LR
  Browser[Responsive web app] --> Next[Next.js pages and Route Handlers]
  Next --> Mongo[(MongoDB)]
  Next --> Redis[(Redis-compatible Key Value)]
  Redis --> Worker[BullMQ worker]
  Worker --> Mongo
  Worker --> Providers[Mailtrap and Web Push]
  Next --> Gemini[Gemini]
  Next -. optional retrieval .-> Vector[(Atlas Vector Search)]
```

## Product data flow

- The browser talks to the Next.js app. Route handlers validate requests, authenticate the session, and scope journal queries and writes to the signed-in user.
- MongoDB stores users, profiles, catalogs, journal entries, plans, conversations, and transactional outbox records.
- Redis supports cache/rate-limit operations and BullMQ queues. Background work handles email, notifications, and leaderboard maintenance.
- Gemini powers streaming coach answers and plan generation. The coach can use read-only, server-defined tools over the authenticated user's recent records. Plan output is checked against app catalogs and nutrition is computed by the application.

## Reliability boundaries

Email and other external work is represented by MongoDB outbox records before delivery is queued. Workers use retries and startup recovery to process pending records again after restarts. This is at-least-once processing: a provider timeout after accepting a message can still make delivery ambiguous.

Redis is not the source of truth for user data. Cache failures can fall back to MongoDB, while sensitive auth and email rate limits fail closed. On Render's configured free Key Value plan, Redis state is not persisted across restarts; see [deployment limits](free-tier.md).

## Main project areas

| Path | Responsibility |
| --- | --- |
| `src/app` | Pages and API Route Handlers |
| `src/features` | User-facing workflows and feature UI |
| `src/models` | MongoDB models and indexes |
| `src/lib` | Authentication, domain logic, AI, cache, queues, and providers |
| `src/workers` | BullMQ processors and schedules |
| `tests` | Unit, component, API, integration, and browser checks |
