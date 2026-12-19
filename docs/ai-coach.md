# Fit-PRO AI coach and plan generation

Both coach endpoints use one LangGraph workflow. It retrieves relevant app references, asks Gemini whether to call the journal tools, and runs only the validated read operations. The answer request receives the resulting evidence and can stream text over SSE. MongoDB stores the conversation. Both endpoints can replay a completed reply for the same conversation and client message ID.

The meal and workout planners ask Gemini for catalog IDs and quantities. The server checks the IDs against the allowed options. Workout choices use the user's available equipment. Meal choices use dietary labels where the catalog has them, and the nutrition engine computes the portion totals. The shared catalogs receive no writes from these endpoints.

## Enable AI in a deployment

Set `GEMINI_API_KEY` on the server. `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` select the generation models. The fallback can take over before the stream sends text. An interrupted answer is reported as an error and stays out of conversation history.

The coach can retrieve its built-in reference text by keyword in every environment. To enable semantic retrieval on MongoDB Atlas, run `npm run ai:index` with the deployment's `MONGODB_URI` and `GEMINI_API_KEY`. Use an account that can create Atlas Search indexes. Wait for `coach_knowledge_vector` to become queryable, then set `AI_VECTOR_SEARCH=true` on the web service. Repeat the indexing command when the references change. [Atlas Vector Search index setup](https://www.mongodb.com/docs/vector-search/indexes/vector-search-type/)

The index contains embeddings of public Fit-PRO reference text. Gemini receives the current question for embedding when vector search is enabled. The generation request can include conversation history, selected profile preferences, and journal results selected through tools for the signed-in user. Journal records are excluded from the vector index.

## Portfolio scope

- **AI engineering** uses Gemini, prompt design, structured output, LangChain tool schemas, LangGraph routing, RAG, embeddings, and Atlas Vector Search.
- **Application engineering** uses TypeScript, React, Next.js, REST, session authentication, MongoDB, and Redis. Docker packages the web process, catalog bootstrap, and BullMQ worker. GitHub Actions exercises the code with test databases and browser journeys.

## Feature roadmap

| Priority | Feature | User workflow and engineering scope |
| --- | --- | --- |
| 2 | Repeat meals and workout templates | Save frequent meals and routines, reuse them from an existing log, and edit portions or sets before saving. Preserve historical values when catalog details change. |
| 3 | Plan adherence and substitutions | Turn a planned item into an editable logging draft, swap it for a catalog option matching the user's preferences, and track completion from confirmed logs. |
| 4 | Personal reports and export | Compare selected periods and download activity in CSV. If the app needs cross-period analytics at higher scale, consider PostgreSQL for a reporting read model and measure the query improvement. |

The dashboard now includes a weekly progress review. Each review uses the viewer's local Monday-to-Sunday calendar and their current targets. It shows logged workouts, protein, and water, counts the days with entries, and links to the dated journals. Suggestions come from the measured progress and work without a model call. Scheduled delivery is a possible follow-up using the existing worker and notification preferences.
