# Deployment

The tracked Render configuration is [`render.yaml`](../render.yaml). It defines the `fit-pro-journal` Docker web service and a Redis-compatible `fit-pro-queues` Key Value service in the Singapore region.

## Render service layout

Render starts the container with `node render-start.mjs`. That entry point bootstraps missing food and exercise catalog records, then starts the Next.js server and BullMQ worker as child processes in the same web service. The worker handles email, notifications, and leaderboard jobs. This single-instance arrangement keeps the current free-tier setup small; it does not isolate or independently scale web and worker resources.

Configure the values marked `sync: false` in Render: `MONGODB_URI`, `GEMINI_API_KEY`, `MAILTRAP_API_TOKEN`, and `EMAIL_FROM`. The Blueprint supplies `APP_URL`, `REDIS_URL`, the mail provider, and generated token/encryption secrets. OAuth and web push need their respective extra variables if those options are enabled; see [configuration](configuration.md).

The Render configuration uses `/api/health/ready` for database and cache probes. `/api/health/live` checks process availability. See [triage, graceful shutdown, rollback and database recovery](operations.md). Verify external providers and worker progress separately.

## First deploy and smoke checks

1. Confirm MongoDB allows connections from the Render service and that `MONGODB_URI` selects the intended database.
2. Confirm Render's Key Value service is available and the web service has the expected `REDIS_URL` reference.
3. Confirm secrets and provider values in the Render dashboard without copying secret values into logs or source control.
4. Wait for the web service health check to pass, then open [fit-pro.live](https://fit-pro.live).
5. Check `/api/health`, then sign in with a test account and verify catalog-backed meal/workout logging, session refresh, and dashboard reload.
6. If you need to verify outbound email or live AI, use a controlled test account and check the provider logs and the app's outbox records. E2E CI uses mock email and AI providers.
7. Verify the worker starts in Render logs and that queue processing and scheduled recovery are active.

The MongoDB email, notification, and leaderboard outboxes are the durable records used to recover pending work after a worker restart. Queue state and rate-limit/cache state live in Redis. The free Render Key Value plan does not persist its data, so queued Redis jobs can be lost on a restart; startup recovery drains pending outbox records and re-registers schedulers.

## Local Docker Compose

The root [`compose.yaml`](../compose.yaml) is a self-hosted development/single-host option. It runs two web containers behind Nginx, one separate worker, and local MongoDB and Redis. It is not the service layout Render uses. Before using it for a public deployment, provide durable, backed-up databases, TLS and host security, monitoring, and an appropriate worker/Redis plan.

```sh
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 app1 app2 worker nginx
```

The Compose web health checks call `/api/health/ready`. Stop the stack with `docker compose down`; add `-v` only when you intentionally want to delete the local MongoDB and Redis volumes.

## Build verification

The Docker build runs the Next.js standalone build and bundles the worker. CI checks lint, TypeScript, Vitest, E2E journeys, and the production build before changes are merged. Run the same checks locally using the commands in the [test guide](../tests/README.md).
