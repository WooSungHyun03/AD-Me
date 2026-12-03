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

None of these are in supabase/migrations (production schema fingerprint gate).
