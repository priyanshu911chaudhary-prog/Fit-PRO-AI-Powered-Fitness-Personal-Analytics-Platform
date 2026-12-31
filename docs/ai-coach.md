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
- New pairs stop at 400 embedded messages. No existing rows are trimmed. GET `/api/coach/conversations` returns summaries, GET `/api/coach/conversations/{id}` returns the thread. Both accept optional `offset` (zero-based, up to 1,000,000) and `limit` (1–100, default 50 with offset). Messages use insertion order and summaries use newest update first. Omitting both preserves the existing full response, including for longer legacy threads. Clients should page large histories. Conversations have no automatic expiry. The owner's DELETE on the detail URL removes the document and embedded messages. Backup retention is deployment-specific.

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
