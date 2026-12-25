# Render free-tier notes

Fit-PRO's Render Blueprint uses a free web service and free Key Value service. This keeps the public demo inexpensive, with limits that matter for user experience and background work.

## What to expect

- Free web services spin down after 15 minutes without inbound traffic. The next request can take about a minute while the app starts.
- Free Key Value instances do not persist data to disk. A restart or upgrade loses Redis data, including queued jobs and rate-limit/cache keys.
- The web server and BullMQ worker currently share the same Render web service. They restart and scale together, and compete for that instance's memory and CPU.
- MongoDB is external to the Render Blueprint. User accounts and logs are stored there; keep independent backups and restrict database access.
- Email, AI, and OAuth features still depend on their external providers and configured secrets. A green web health check alone does not verify those features.

The worker re-registers recurring jobs and scans MongoDB outboxes for pending email, notification, and leaderboard work on startup. This provides recovery for outbox-backed work after Redis restarts; it does not make Redis queue data durable or prevent every duplicate at an external provider boundary.

## When to change the setup

For a higher-availability public service, use a paid always-on web instance and durable Redis/Key Value plan, then consider splitting the worker into its own service. Monitor worker restarts, Redis memory, failed outbox records, provider errors, and MongoDB backups.

Render's limits can change. Check the current [free instance limitations](https://render.com/docs/free) and [Key Value persistence documentation](https://render.com/docs/key-value) before relying on a plan for production workloads.
