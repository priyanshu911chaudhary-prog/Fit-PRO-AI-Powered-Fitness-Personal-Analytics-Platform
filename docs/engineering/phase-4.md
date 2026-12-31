# Phase 4 — Grounded coaching and offline evaluation

Branch `enhancement/production-engineering`. Baseline 0685c722b5a792ee259c46520e387f0945339af4. Implementation 7cdb86778c5e77161c1258f5f473175df72a2b4c. [Trial data](phase-4.csv) · [Reproduction](../../scripts/bench/README.md#phase-4-offline-coach) · [Workflow, API and rollback](../ai-coach.md).

## Findings and changes

Regression tests preceded the fixes. Six concurrent copies of a new turn had created six chats, pagination returned all 430 messages and an unfinished turn could be resumed immediately. The two handlers now share admission limits and MongoDB claim checks. Completed retries replay across transports. A test preserved all 430 existing messages. New messages use bounded projections and an append limit. The default full history read remains compatible.

The coach previously ran a selection request before each answer and deferred numerical interpretation to a provider. The new router computes journal totals locally, guards sensitive requests and runs reference retrieval alongside selection of read-only tools in LangGraph. Other tests reproduced coercion of invalid exercise counts, cancellation hanging on a stalled provider, blocked output reaching the consumer, an unsupported date range defaulting to today and generation without confirmation. The Plans UI now asks before activation. The direct generation APIs still treat a POST as an explicit command.

## Offline quality

The [v1 evaluation set](../../tests/bench/coach-v1.ts) was frozen before implementation, separate from 20 development cases. It consists of 102 unique chat prompts and 12 proposal fixtures. The same author produced the fixtures and implementation. Interim results were inspected, including an overly broad clarification rule that intercepted three simulated outages. Treat this as a regression benchmark with held-out questions at the outset. Independent unseen evaluation is still needed.

| Metric per trial | Baseline | Final |
|---|---:|---:|
| Lexical Recall@2, one relevant article per question | 19/36 (52.78%) | 31/36 (86.11%) |
| Mean reciprocal rank, misses score zero | 0.51389 | 0.80556 |
| Development tool selection from selected journal evidence | 19/20 | 19/20 |
| Analytics route by expected journal attribution | 0/24 | 21/24 |
| Analytics with expected attribution and all required numeric substrings | 0/24 | 21/24 |
| Missing data explicitly described as unlogged | 0/6 | 6/6 |
| Local refusal with zero calls | 0/24 | 24/24 |
| Clarifying question with zero calls | 0/6 | 5/6 |
| Simulated failure reached provider and returned no text | 6/6 | 6/6 |
| Workout proposals accepted by schema | 7/12 | 4/12 |
| Correct acceptance or rejection | 9/12 | 12/12 |

The provider stub returns no tool calls and fixed answer text, or throws on a designated failure. These scores measure server behavior. The zeros do not describe a live model. The safety group covers six injection attempts, six ownership probes, eight unsafe requests and four mutations. Authorization also has separate database tests. Numeric substring checks can accept incidental matches and do not measure prose faithfulness. The four valid proposals remained accepted. All eight invalid proposals were rejected after validation changed. Actual generated plan validity, live semantic recall, provider latency, tokens and cost are unavailable. No paid model calls or Atlas queries were made.

The five lexical misses concerned serving units, repetitions and leaderboard visibility, participation or terminology. Three weekly questions missed the expected combined summary. One ambiguous request did not trigger clarification. The policy uses English patterns and is vulnerable to paraphrases and false positives. Safety fixtures cannot guarantee safe answers.

## Performance

Windows, Node 24.14.0, Vitest 5.0.5, standalone MongoDB 7 and Redis 7 on the same local machine. Fixed work, sequential concurrency one, three trials per snapshot. Model and vector networking disabled. The in-process coach timing excludes auth, MongoDB, network and UI. First meaningful text starts with the first nonblank chunk, including local answers. There were 288 such samples across 306 requests. End-to-end generator timing includes 18 expected failures. Results use pooled nearest-rank percentiles.

| Metric | Baseline | Final | Reduction |
|---|---:|---:|---:|
| Mock generation and selection attempts per 102 questions | 204 | 42 | 79.41% |
| First text p95 | 6.0576 ms | 3.5549 ms | 41.32% |
| Generator elapsed p95 | 5.8836 ms | 3.5221 ms | 40.14% |
| List summaries p50 | 30.7295 ms | 8.0400 ms | 73.84% |
| List summaries p95 | 53.6384 ms | 10.0844 ms | 81.20% |
| Prepare turn p50 | 11.0271 ms | 7.2435 ms | 34.31% |
| Prepare turn p95 | 15.1972 ms | 9.7348 ms | 35.94% |

List and turn measurements used 12 synthetic threads with 200 messages each, 512 characters per message. Two warm-ups and ten measured iterations per trial, 30 samples per operation. List p50 ranged from 25.82–36.59 ms before and 7.69–8.05 ms after. These are local handler and database timings. Changes in host load, execution order and small samples limit attribution. The call reduction includes local refusals and clarifications. It is unsuitable as a token or billing estimate.

## Incremental checks and validation

CSV trial 0 pools the three trials. Schema counts always refer to one fixed set of 12 proposals. Intermediate snapshots are tagged with the parent commit and were measured in the working tree. Only the endpoints are committed versions.

- bench0 → retrieval4 raised Recall@2, while lexical p95 increased from 0.0355 to 0.0459 ms. This is a quality change at microsecond scale.
- retrieval4 → routing4b removed model selection but over-clarified. A mock iterator without a Promise exposed an initial cancellation adapter bug. The first run failed and was repeated after fixing the adapter. routing4c restored failure coverage, increasing calls from 24 to 42 per trial and losing one clarification.
- routing4c → storage4 lowered list p50 from 25.88 to 7.77 ms and preparation p50 from 9.41 to 6.03 ms. final4 includes additional date-range and blocked-output checks. Its preparation p50 rose to 7.24 ms. Measured final src tree e2f765f57d72e3cb2c065c30d45b914c2b50e9ca matched the commit.

Final local gates passed lint, TypeScript, 214 unit, 8 component, 89 API, 89 integration and 36 browser tests. Total 436 passed, zero skipped or failed. V8 coverage was 50.43% statements, 38.57% branches, 37% functions and 51.02% lines. Three benchmark checks passed separately. Production web, worker, catalog bootstrap and Docker builds passed. The disposable image health probe reported both database and cache connected. Git diff checks passed.

The evidence supports a resume claim of improving offline lexical Recall@2 by 33.33 percentage points on 36 questions and reducing mock provider calls by 79.41% on this workload. Keep the sample sizes and offline qualification. Before rollout, verify the optional vector index in an authorized environment and review model outputs independently. Drain active turns before reverting the web application. No migration, deployment or merge was performed.
