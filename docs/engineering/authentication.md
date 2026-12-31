# Authentication and session operations

## Scope

The public login, refresh, logout and current-user endpoints retain their JSON envelopes, bearer compatibility and cookie paths. Next.js proxy redirects are a navigation convenience. Route authorization checks signed access credentials and MongoDB state, including on cache hits. `withOptionalAuth` treats stale credentials as anonymous. Access and refresh use distinct configured secrets. Use independent high-entropy values and retain the existing keys during migration.

## Session lifetime and rotation

- Each password or provider login starts a new session with a random UUID. A device means one sign-in, not a persistent hardware identity. A user holds at most 32 session records in insertion order. The oldest inserted record is evicted when that cap is exceeded. Expired records cannot authorize access and age out on later sign-ins. There is no new service or collection.
- Newly issued access tokens contain a session ID and account version. Profile completion preserves them. The database checks the session and expiration and compares the account version with the signed value. Access defaults to 15 minutes. Refresh defaults to a sliding seven days. HttpOnly cookies use the actual remaining signed lifetime, SameSite Lax, and Secure in production. Refresh is scoped to /api/auth.
- POST refresh, GET refresh and GET me share one rotation path. Verify the JWT, identify the user and compare its SHA-256 digest with the current session. A single conditional MongoDB update checks the user, version, session ID and old digest before replacing that array element. Only one writer can match. There is no in-process lock or replica-set requirement.
- Concurrent losers look up the winner. For 30 seconds the immediately preceding digest can receive the same successor, regenerated using the signed claim inputs and server signing key. The server checks its digest before returning it. Raw bearer tokens are absent from new session records. Keep signing format, claim ordering and key material stable across replicas. No tokens should enter logs.
- After grace, a valid superseded refresh JWT with a recognized session ID revokes that family and emits `auth.refresh.replay`. Invalid, expired and unknown credentials are denied. An immediately preceding bearer within grace is indistinguishable from a legitimate retry. Very late requests or requests more than one generation behind can cause sign-in again. Monitor replay counts after rollout.
- Logout removes the signed-in session, falling back to a verified refresh when access expired. Password change checks the previous password hash and version. Reset checks the token digest, version and expiration at the write. Both replace the password hash, increment tokenVersion and remove outstanding reset and session material in one operation. The update explicitly hashes with bcrypt cost 12 because updateOne bypasses the save hook.

## Compatibility and rollback

Existing JWTs without a device ID or token-use claim remain accepted with the legacy version check. No token secrets change and no bulk migration runs. A new login does not overwrite a legacy refresh credential. A valid old current refresh or a still-valid predecessor migrates lazily on first use. The conditional write removes the legacy raw fields and appends a hashed session. The predecessor retains only its original remaining grace. Dormant legacy records can still contain raw values until migrated, signed out or reset. Plan a separate reviewed cleanup after all old lifetimes have elapsed.

Old access JWTs cannot identify individual browsers. A legacy logout invalidates the unbound cohort with a hidden flag and removes old refresh material while keeping modern devices. Already migrated legacy access credentials can remain usable until their own expiry unless separately revoked. Password reset or change revokes all generations.

Deploy all API replicas together after staging checks. Avoid mixed writers. To roll back UI changes keep the session-aware server. If reverting server logic, first stop issuing new credentials and drain traffic. Keep the revocation-aware access guard and refresh reader until the new sessions expire or users sign in again. A direct downgrade to the old verifier would ignore per-device revocation and cannot restore migrated refresh values. Do not repopulate plaintext fields or restore old credentials from backups. If a full downgrade is unavoidable, coordinate a separate approved forced reauthentication before enabling old readers.

## API additions

Both endpoints use authenticated ownership from the access JWT and private no-store responses.

| Method and path | Request | Response |
|---|---|---|
| GET /api/auth/sessions | No user ID | 200 with data.sessions, an array of id, current, issuedAt and expiresAt. Times are epoch milliseconds of the latest refresh JWT. No hashes, email, IP or bearer credentials. |
| DELETE /api/auth/sessions | JSON object containing only id, a UUID | 200 on revocation. 400 for invalid input or this session. 404 for absent or unowned IDs. Use POST /api/auth/logout for the current browser. |

Profile → Account security → Manage sessions lists active migrated sessions on demand. Login responses retain existing token fields for API clients. Browser code uses cookies. Sign-out clears React Query memory and coach selection keys are scoped to the authenticated user. The previous global chat pointer is ignored. No messages are stored in that key.

## Request and provider boundaries

- Configure APP_URL to the exact public origin. Wrapped writes reject mismatched Origin, opaque origins and cross-site Fetch Metadata. Non-navigation refresh reads also reject foreign origins. Headerless native clients retain bearer support. Top-level redirect restoration remains available. This protection depends on browsers sending authentic headers and does not mitigate same-origin script compromise.
- TRUSTED_PROXY_HOPS defaults to 0. Only enable it when direct access is blocked and every trusted ingress appends a verified peer address to X-Forwarded-For. Count from the right. With one isolated nginx layer use 1. Verify the actual Render chain before enabling. Missing or invalid addresses share a fallback bucket, which can throttle unrelated clients. Address limits and email-derived login limits fail closed on Redis failure. Existing plaintext email limiter keys expire naturally. Hashed keys start a fresh window.
- Reset and verification paths are templated in handler logs. Production unexpected failures use generic messages. Handler logging records error counts and server-generated request IDs. Also review external proxy and platform logs independently before deployment.
- Google and Microsoft redirects check state and clear state cookies. Microsoft additionally requires PKCE and verifies the signed ID token, tenant-specific issuer, client audience, expiry and subject. Existing provider bindings use Google subject or Microsoft tenant plus subject. A matching email alone no longer grants access. Users with a conflicting email should use the original method. Ambiguous or historical provider IDs require identity-verified support, never automatic email relinking. Live provider consent and redirects still require staging verification.
- Account export and destructive deletion are outside this credential migration. They require an agreed retention policy for journals, notifications, backups, leaderboards and AI history.

## Reproduction

Use [the isolated setup](../../scripts/bench/README.md) with disposable databases. Run the full gates and the extra coach harness. The session regressions live under tests/integration/auth-sessions.test.ts, tests/api/auth-boundaries.test.ts, tests/components/logout-cache.test.tsx and tests/e2e/journeys/15-device-sessions.spec.ts.

After one fresh HTTP benchmark and before its Compose teardown, run `node scripts/bench/sessions.mjs`. It uses a separate random fixture on the same loopback stack. For each of three trials it signs in once, sends simultaneous refresh requests using the same token at widths 10, 25 and 50, and verifies the last successor works. It asserts one distinct successor per burst. Results in coverage/sessions.json record HEAD and the staged src tree. Use a clean checkout or stage the exact source under test and verify the tree against `git rev-parse HEAD:src` after commit. The pre-existing API harness still uses synthetic legacy access tokens for its read and write scenarios. Use the explicit session experiment for device-bound rotation.

## Regression evidence

The first targeted run exposed 13 failures. Eight simultaneous refreshes issued eight different successors. Four mixed legacy requests issued four. Concurrent reset attempts both succeeded. Regression tests now require a single refresh successor and a single successful reset. They exercise legacy grace, device independence, expired access recovery, expired refresh denial, post-grace replay, password revocation, ownership, invalid OAuth state, malformed requests, proxy spoofing, log redaction and cache clearing. The browser test signs out another browser and verifies access is denied there.

Before committing the session change, lint, TypeScript, 364 Vitest checks, 36 Playwright checks, production and worker builds, Docker build and the offline coach benchmark passed. An earlier targeted registration run timed out during cold compilation. The unchanged full suite passed with retries disabled.

## Design references

[OAuth security BCP](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14.2), [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [Microsoft ID claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference) and [Google sign-in verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
