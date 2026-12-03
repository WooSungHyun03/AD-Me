# AI-reviewed recommendations (advertiser and creator modes)

Rules no longer decide what is shown as "recommended". They only prefilter candidates (category, subscriber range, availability, candidate pool) and supply evidence. The list that is shown as recommended, its order (advertiser mode) and its reasons come from the local AI worker.

## Advertiser mode (`/recommendations`)
1. `recommendCreators` (server action, `src/app/recommend-creators.ts`) prefilters eligible registered creators and public channels, then queues one `brand_recommendation` job (`brand_recommendation_create`).
2. `scripts/intelligence_worker.py` leases the job and returns an ordering of the whole candidate set plus a reason per candidate.
3. `GET /api/intelligence/recommendation` validates the output (Zod, `src/lib/brand-recommendation-ai.ts`). The client re-validates it against the candidate ids it holds: an unknown or missing id rejects the whole result.
4. `RecommendationBrief` renders the "AI가 고른 추천 순위" list only from the validated result (`aiRankedList`). Until then it shows "AI가 후보를 검토하고 있어요".
5. No result: "AI 분석 대기 중이에요" (still queued after about 165 s; the job stays queued and "다시 확인하기" resumes polling) or "AI 분석을 지금 사용할 수 없어요" (failed, invalid output, could not be queued; "다시 시도" resubmits). Free-trial exhaustion, signed-out and wrong-role accounts get their own message. An opt-in button reveals the candidates under the label "기본 정렬(AI 미사용)", with no rank, no AI badge and no AI reason.

## Creator mode (`/creators/collab`)
1. Rules prefilter (subscriber range, own channel excluded) and rank a pool of up to 12 candidates. The overlap score is shown only as a reference.
2. On each search (submit, size preset, YouTube channel analysis, and once for a prefilled profile) the top 3 candidates (`AUTO_REVIEW_COUNT`) are sent to `POST /api/intelligence/creator-affinity` automatically, and the status is polled every 4 s (the endpoint allows 60 polls per minute per account).
3. Only candidates whose review finished (validated by `creatorAffinityOutputSchema`) appear under "AI가 검토한 추천 후보", with the AI-written reason and collaboration idea. The rule-based idea text is gone. The rest are listed under "기본 정렬(AI 미사용)", each with an "AI 검토 받기" button.
4. Repeating the same search reuses the existing job (the database dedupes by source version), so it does not use another trial run.

## What must be running
- The local intelligence worker (`scripts/intelligence_worker.py`) with Ollama and the models `qwen3:1.7b-q4_K_M` / `qwen3:14b-q4_K_M`, connected to Supabase.
- `llm_enabled` on in `adme_ops.resource_controls`; otherwise the queue call is refused and the UI shows the unavailable state.
- Without the worker nothing is lost: jobs stay queued, the UI says it is waiting, and results appear once the worker runs.

## Limits of this change (no migration was added)
- Entitlement is unchanged: 3 free runs per account and SKU, then `brand_ai` / `creator_ai`. Each creator-mode candidate is its own job (one run each), so the automatic top-3 review uses up to 3 free runs on the first search.
- Creator mode has no list-level job kind. The AI reviews and explains each candidate, but the database job cannot re-rank the list. Giving the AI the final ordering there needs a new `creator_affinity_rank` job (SQL plus worker change, applied by the DB owner). The app already degrades correctly without it.
