# fit-PRO résumé deployment

Use the training-journal homepage from the tracked application. Build from a clean checkout that includes the deployment files. Keep the local abandoned landing-page experiment outside the deployment checkout.

## Provision

1. In your Oracle Cloud home region, select an Always Free eligible Ampere A1 VM with Ubuntu, within the allowance shown in your account. A practical starting size is 2 OCPUs and 12 GB if the console confirms eligibility. Keep the SSH private key on your machine. Install Docker Engine and the Compose plugin on the VM.
2. Point a DNS hostname you control at the VM's public IPv4 address. Allow inbound TCP 80 and 443 in both the cloud network rules and host firewall. Limit inbound SSH to your administration address. The Compose stack only publishes the HTTPS proxy.
3. Create an Atlas Free cluster and a database user restricted to the application's database. Allow the VM's outgoing public IP in Atlas. Use a database name in the connection string. Configure a verified Mailtrap sending identity and transactional API token so new users can receive verification links.

## Configure on the VM

From the repository root, create a private environment file with `umask 077` followed by `touch .env.production`. Set these entries in a local editor on the VM.

| Entry | Value |
| --- | --- |
| PUBLIC_HOST | Public DNS hostname without a scheme or slash |
| MONGODB_URI | Atlas connection string for the production database |
| ACCESS_TOKEN_SECRET, REFRESH_TOKEN_SECRET, EMAIL_PAYLOAD_SECRET | Generate each separately with `openssl rand -hex 32` |
| MAILTRAP_API_TOKEN, EMAIL_FROM | Transactional sending token and verified sender |
| GEMINI_API_KEY, GEMINI_MODEL | To enable live coaching, select a model available within the project's free quota |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Matching Web Push keys and contact URI for push delivery |
| Google or Microsoft OAuth settings | Optional, as documented in the deployment runbook. Register the exact public HTTPS callback URL |

Compose sets the production URL, Redis address and email provider. Set public browser keys before building. Keep real credentials out of source control.

## Launch and verify

```sh
docker compose --env-file .env.production -f compose.free.yaml config --quiet
docker compose --env-file .env.production -f compose.free.yaml build web
docker compose --env-file .env.production -f compose.free.yaml up -d
docker compose --env-file .env.production -f compose.free.yaml ps
docker compose --env-file .env.production -f compose.free.yaml logs --tail=80 worker https
```

For the first deployment, seed the exercise and food catalogs in the new, empty database. The seed scripts and development dependencies are available in the Docker builder stage. Run this from the same checkout after bringing the stack up. The seed guard is deliberately enabled only for this one command.

```sh
docker build --target builder -t fit-pro:seed .
docker run --rm --network fit-pro_default --env-file .env.production -e NODE_ENV=production -e REDIS_URL=redis://redis:6379 -e ALLOW_PRODUCTION_SEED=true fit-pro:seed npm run seed
```

Open the public site over HTTPS. Check `/api/health`, then register a fresh account, receive its verification email, complete onboarding and log a catalog meal and water. Reload the dashboard and check the recorded totals. Test a streaming coach reply and push subscription if configured. Health alone does not prove email, AI or push delivery. Keep database backups independent of the VM and keep the Redis and certificate volumes across updates.
