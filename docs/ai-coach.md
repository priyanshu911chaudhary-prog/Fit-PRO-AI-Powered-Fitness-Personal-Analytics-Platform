# AI coach and plans

Fit-PRO uses Gemini for the streaming coach and meal/workout plan generation. LangGraph coordinates the coach flow; LangChain tool schemas validate its read-only journal tools.

## Coach request flow

1. The authenticated route validates the message and prepares an idempotent conversation turn.
2. The graph retrieves matching public Fit-PRO references. Atlas Vector Search is optional; keyword retrieval remains available without it.
3. Gemini may select read-only tools for the signed-in user's recent workouts or meals. The server builds that context from the authenticated user's MongoDB records; tool calls cannot choose another user or mutate the journal.
4. Gemini receives the question and selected evidence and streams the answer to the browser using server-sent events.
5. A complete answer is saved to the user's conversation. Interrupted or incomplete generation is not saved as a completed reply.

The prompt treats journal and retrieved text as data, limits the response to general wellness guidance, and directs medical questions to a qualified professional. These controls improve behavior but do not make generated advice medical care.

## Plans

Meal and workout plans use profile preferences. The model proposes catalog-backed items; server validation checks proposed IDs and the application computes nutrition values from catalog data. The API persists plans only after the generated output passes validation.

## Configuration

Set `GEMINI_API_KEY` on the server. `GEMINI_MODEL` selects the primary model and `GEMINI_FALLBACK_MODEL` can be used before answer text begins. The key is never sent to the browser.

Semantic retrieval is optional. Set `AI_VECTOR_SEARCH=true` only after running `npm run ai:index` against the target MongoDB Atlas database and confirming the `coach_knowledge_vector` index is queryable. The index contains public reference text, not private journal records. Gemini embeds the query when vector retrieval is enabled.

Tests use a deterministic mock provider and do not consume live Gemini quota. For deployment checks, use a controlled account and verify the streamed response and saved conversation in the app.
