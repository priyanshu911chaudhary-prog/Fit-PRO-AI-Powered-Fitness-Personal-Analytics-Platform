# AI coach and plans

## Data flow

```mermaid
flowchart TD
  A[Authenticated SSE or JSON] --> B[Shared Redis quota and MongoDB turn claim]
  B -->|Completed retry| C[Replay stored answer]
  B --> D[Classify on server]
  D -->|Refuse or clarify| E[Local reply]
  D -->|Totals| F[Owner-scoped MongoDB aggregation]
  F --> E
  D -->|Coaching| G[LangGraph]
  G --> H[Lexical and optional Atlas retrieval]
  G --> I[Allowlisted LangChain journal tools]
  H --> J[Gemini with bounded history and evidence]
  I --> J
  J --> K[Check streamed output]
  K --> L[Commit complete answer if claim still valid]
  E --> L
```

## API and persistence

- POST `/api/coach` streams SSE. POST `/api/ai/chat` returns JSON. Send a trimmed `message` of 1–2,000 characters, optional `conversationId` and a fresh `clientMessageId` of 1–128 characters. Reuse the key and message across transports for retries. Omitting the key forfeits deduplication. The server accepts the legacy history field but builds context from stored messages. The browser supplies an IANA `X-Timezone` header. Invalid or missing values use UTC.
- Both transports share 15 attempts per signed-in user per minute, two concurrent generations per user and one per conversation. Redis failure closes admission. Excess attempts return 429. An SSE error after headers arrives as an error event. A concurrent turn, key conflict, superseded retry or full chat returns 409. Retry a busy chat later. Start another chat for a full thread.
- A first key maps to an owner-specific ObjectId via a truncated SHA-256 digest. Subsequent keys are scoped to their conversation. Keep the same conversation ID once received. The digest is an identifier only. MongoDB filters include the authenticated owner. A 90-second claim fences stale writers. On interruption, an unanswered user entry can remain. A retry can reclaim the latest unfinished turn after cleanup or expiry. Completed retries return stored content. A dropped request can still incur provider usage.
- New pairs stop at 400 embedded messages. No existing rows are trimmed. GET `/api/coach/conversations` returns summaries, GET `/api/coach/conversations/{id}` returns the thread. Both accept optional `offset` (zero-based, up to 1,000,000) and `limit` (1–100, default 50 with offset). Messages use insertion order and summaries use newest update first. Omitting all paging arguments preserves the full response, including for longer legacy threads. The detail route also accepts `?latest=30` (1–100, mutually exclusive with offset and limit). It returns the tail in insertion order and its zero-based `conversation.offset` in one owner-scoped read. The web client uses this offset to request the preceding 30 messages or the remaining prefix. The history drawer shows 20 summaries per page with one extra row fetched to detect continuation. Concurrent changes to summary order may require reopening the page. Conversations have no automatic expiry. The owner's DELETE on the detail URL removes the document and embedded messages. Backup retention is deployment-specific.

## Grounding and limits

The server computes logged workout count and minutes, meal count, calories and protein, and water milliliters for today, yesterday or the trailing seven local calendar days including today. This is a rolling window even for “this week”. Workouts and meals prefer the stored day and fall back to creation time for absent dates. Water uses local midnight boundaries. Missing logs do not establish inactivity. The classifier uses English patterns and can miss a request or over-refuse. It does not calculate plan adherence.

Gemini receives the question, up to six stored messages of 600 characters each after filtering, selected profile preferences and relevant evidence. Recent journal tools accept no arguments and expose at most three titles and amounts per type. They cannot write records or change identity. User text, titles and history can still contain sensitive data. Avoid including secrets. The workflow treats these fields as untrusted. References displayed after generation identify retrieval results and do not verify each model claim.

The answer budget is 1,024 output tokens and 10,000 characters. A 45-second deadline bounds the graph and generation with 18-second provider attempts. Fallback can run before streaming starts. Partial sentences are buffered for policy checks and only a completed STOP answer is saved. Previously displayed chunks cannot be recalled. Pattern checks, provider filters and instructions cannot guarantee safety, factual accuracy or resistance to all prompt injection.

Chat never writes activity or plans. The Plans page asks for confirmation before generating and activating a replacement. Direct authenticated generation POSTs remain explicit activation commands for compatibility. The provider selects bounded catalog IDs and quantities. The server validates selections and structured plans, computes nutrition from the catalog and rejects malformed responses before use.

## Optional vector search

Use `GEMINI_API_KEY`, `GEMINI_MODEL` and optional `GEMINI_FALLBACK_MODEL` server-side. Leave `AI_VECTOR_SEARCH=false` for lexical-only operation. The following steps make provider calls and require authorized credentials and an Atlas cluster.

1. Review the six original Fit-PRO articles in `src/lib/ai/knowledge.ts`. Bump the corpus version when changing articles. Chunk IDs include version, article key, ordinal and content digest. The 512-character splitter prefers sentence boundaries. Each current article fits in one chunk.
2. Run `npm run ai:index` to upsert public chunks with normalized 768-dimensional Gemini embeddings in `coach_knowledge`. The new cosine index `coach_knowledge_vector_v2` filters by version and model. Wait for Atlas readiness.
3. Run `npm run ai:index -- --verify` to require vector-only hits for the current articles using their titles. This checks connectivity, dimensions, indexing and retrieval. Measure independent semantic queries separately before rollout.
4. Enable `AI_VECTOR_SEARCH=true` only after verification. This sends coaching queries to Gemini for embedding. Exact top-four vector hits scoring at least 0.75 and matching current chunk IDs enter reciprocal rank fusion with the top two lexical matches. Return up to three references. The score cutoff needs live calibration. A failed search falls back to lexical retrieval. Check sanitized warnings.

Roll back search by disabling the flag. Keep the original index and documents through rollback. For an application rollback, drain in-flight turns first and restore the previous web image. No schema migration or history rewrite is required. Older code lacks the new admission and replay safeguards.

## Weekly coach

On Dashboard, open **This week** in Weekly progress review. **Suggest a goal** compares two completed Monday–Sunday weeks. The card shows the source, logging history, matched workout sessions when available, proposal dates and a tactic. **Approve goal** schedules a seven-day logging commitment starting the following Monday. **Dismiss** closes the proposal for that week. Both decisions are final. A draft has no effect on goals, logs, scores or active meal and workout plans.

```mermaid
flowchart LR
  A[Owner-scoped journal tool] --> B[Two completed weeks and current plan]
  B --> C[Calculate adherence and logging changes]
  C --> D[Retrieve app reference]
  D --> E[Gemini tactic or local fallback]
  E --> F[Pending proposal]
  F -->|Approve| G[Scheduled logging goal]
  F -->|Dismiss| H[Dismissed]
  G --> I[Current week progress]
  I --> J[Completed weekly review]
  J --> A
```

### Interpretation

- A day counts once for each journal with at least one entry. Missing logs do not establish missed meals, hydration or exercise. The coach measures recording habits. It does not prescribe intake or training volume.
- The comparison uses an active workout plan created by the beginning of the previous week. Every scheduled day needs a complete set of catalog IDs. A match requires one 100%-complete workout containing every exercise ID for that day. Maximum matching prevents reuse of a workout across multiple plan days. Sessions can share a calendar date. This proxy ignores sets, repetitions and day order. Past activation intervals are unavailable, so the comparison uses the current plan.
- The coach prioritizes the less frequently logged of meals and water. When tied with nonzero coverage and an unmatched plan day, it selects workout logging. Other ties prefer declining water coverage, then meals. The target adds one logging day, capped at seven and at the plan length for workouts. It can maintain coverage at the cap.
- A zero-argument LangChain tool reads the authenticated owner's data. LangGraph retrieves an original reference by topic. When configured, Gemini receives summary counts, dates, adherence, focus, target and the reference. It selects only routine, reminder or review. A strict schema rejects extra fields and incomplete output. The server owns all numerical values and displayed text. Without credentials, with mock mode, or on a failed selection, a local rule chooses the tactic. The provider label reflects this choice.
- The dashboard fetches live totals through today and the preceding completed week's result. Reload or refocus to refresh. Calendar windows advance on Mondays without scheduled writes or provider calls. This design avoids a recurring job and unsolicited notifications. Backdated edits can change the displayed outcome. Week selection uses the current request timezone. Progress uses the recorded proposal timezone, so switching zones around midnight can affect visibility.

### Authenticated API

All requests use `/api/coach/weekly` with the same session and origin checks as the rest of the dashboard. Responses use the standard private, no-store envelope. Use an IANA `X-Timezone` header. The fallback is UTC.

| Method | Input | Result |
|---|---|---|
| GET | No body | `forWeek` is the next Monday. `next` holds the proposal or decision. `current` and `completed` hold approved goals with logged days and goal status. Absent values are null. |
| POST | `{"start":"YYYY-MM-DD"}` using the GET value | Returns a pending proposal, or the stored record for a retry. Only next week's proposal can be created. |
| PATCH | `{"id":"<proposal id>","decision":"approve"}` or `dismiss` | Atomically decides a pending proposal. Repeating the same decision returns the original timestamp. |

Unknown write fields are rejected. Another user's ID returns 404. A conflicting or expired decision, stale week or busy generation can return 409. Reload after a conflict. New generation attempts share a five-per-ten-minute limit per user. Redis failure closes generation admission. Existing drafts and decisions can still be read or decided without generating again.

### Storage and operations

MongoDB `weeklygoals` stores a versioned proposal snapshot with owner, timezone, start, aggregate evidence, source, provider, tactic and creation time. A decision adds actor, status and timestamp in one conditional update. Records persist for audit, without automatic expiry. An undecided past proposal remains inert. No activity entries or existing plans are updated.

Verify the unique compound index on user and start before rollout. A deterministic owner/week ID also guards concurrent inserts. In-process retries share generation, including cancellation of the initiating request. A 25-second owner-token Redis lease coordinates workers. A crashed worker can leave the lease until expiry. An ambiguous remote failure can still incur model usage. Retry with the original start after checking GET. Roll back by restoring the previous app image and retaining the collection. No existing records require migration.
