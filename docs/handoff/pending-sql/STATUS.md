# Pending SQL status (hosted DB `ivtdfioypmzknlhinstg`)

| File | State |
|---|---|
| 20261202900007_hide_example_creators.sql | APPLIED 2026-12-02 (10 example creators unpublished) |
| 20261202900008_rename_example_advertisers.sql | APPLIED 2026-12-02 (20 advertisers renamed; no intro text needed changes) |
| 20261202900009_delete_own_campaign.sql | APPLIED 2026-12-02 (`public.delete_own_campaign`) |
| 20261202900010_directory_rich_metadata.sql | APPLIED 2026-12-02 (user-approved; alters live function `adme_ops.youtube_directory_page` so /creators shows 영상 수 / 총 조회수). |
| 20261203900011_real_korean_brands.sql | APPLIED 2026-12-03 (20 advertisers replaced by real Korean brands, 20 postings rewritten, 10 hidden placeholder advertisers deleted) |
| 20261203900012_affinity_ai_for_brands.sql | APPLIED 2026-12-03 (`creator_affinity_idea_create_for`, `get_idea` also allows advertiser accounts) |

| 20261203900013_affinity_authorize_brands.sql | APPLIED 2026-12-03 (`adme_release.authorize_ai_run` accepts advertiser accounts for the partner search; they use the brand_ai allowance, 3 free runs) |
| 20261203900014_lift_ai_free_run_cap.sql | NOT APPLIED: the editor change was blocked by the permission classifier. Raises the free-run cap from 3 to 100000 (billing gate, needs the owner's explicit go-ahead). Until then the advertiser account answers 'free trial used up' |
| 20261203900015_bulk_advertisers_postings.sql | APPLIED 2026-12-03 (43 more real Korean advertisers with example accounts `adme-public-example-bNN@example.com`, profiles and 86 postings; 63 published advertisers, 146 postings in total) |
| 20261203900016_bulk_existing_advertiser_postings.sql | APPLIED 2026-12-03 (two more postings for each of the first 20 advertisers; their first posting got a new deadline and timeline) |
| 20261203900017_bulk_creator_collabs.sql | APPLIED 2026-12-03 (52 example creator accounts `adme-public-example-cNN@example.com`, each with one collaboration call; 62 calls in total) |
| (channels, not saved) | APPLIED 2026-12-03 (500 YouTube channels added through four insert chunks; directory shows 599 featured channels) |
| 20261203900018_creator_campaign_match_services.sql | NOT APPLIED: the permission classifier blocked clearing the SQL editor for it. Adds the products `campaign_match` (4,900) and `bulk_apply` (9,900), allows them in the order function, and removes the free-run ceiling of the local-model features (supersedes ...0014, which would break the used_runs check), adds the local-LLM job kind `campaign_match` (create/get RPCs, worker queue, quotas) and opens TEST billing (`set_test_billing`). Until it runs, /recommendations?mode=creator answers that matching is unavailable. |
| 20261203900019_interests_and_message_draft.sql | NOT APPLIED (tested on the local disposable DB). Adds `public.creator_interests` (creator's 관심 광고사/협업글, RLS own rows) and the local-LLM job kind `message_draft` (create/get RPCs) for the AI-written bulk message. Needs 0018. Now role-agnostic (any creator or advertiser account can save interests and request an AI draft; edited 2026-12-04 while still unapplied). Until it runs, 관심 등록 shows a preparing notice and AI 자동 작성 falls back to a labelled basic template. |
| 20261203900020_ai_recommendations_open_to_both_roles.sql | NOT APPLIED (tested locally). Widens the role checks of campaign_match, brand_recommendation and their free-run gates so advertiser AND creator accounts can use every AI recommendation. Needs 0018 + 0019. Until it runs, the other role gets a server error from the model step. |

None of these are in supabase/migrations (production schema fingerprint gate).

| 20261203900021_account_mode_switch.sql | APPLIED 2026-12-03 (`public.switch_my_mode`: one account can switch between advertiser and creator mode; security definer, authenticated only, staff accounts not switchable; file lives here, not in supabase/migrations, so the production schema fingerprint is unchanged) |
| 20261203900022_no_self_proposals.sql | APPLIED 2026-12-03 and verified (trigger `proposals_no_self` enabled on public.proposals; blocks a proposal where advertiser and creator user are the same account). Files live here, not in supabase/migrations, so the production schema fingerprint is unchanged |
| 20261203900023_no_free_runs.sql | NOT APPLIED (tested locally). Removes every free allowance: AI recommendation runs, campaign_match/bulk_apply (also no free pass for advertisers), the 30-day free campaign and collaboration post, and the 20 free new conversations. Needs 0018 + 0020. The billing boundary is unchanged: while `adme_release.billing_enabled()` is false nothing can be bought, so calls still pass; enable TEST billing to make purchase mandatory. |

- 20261203900024_any_account_can_buy.sql: PENDING in production (lets any account buy any pass; applied locally only)
- 20261203900025_free_posts_one_ai_pass.sql: PENDING in production (campaign/collab posting free, one AI pass; applied locally only)
- 20261203900026_repair_worker_finish_chain.sql: PENDING in production (repairs looped worker finish chain caused by applying 0019 twice; applied nowhere yet needed in prod)
