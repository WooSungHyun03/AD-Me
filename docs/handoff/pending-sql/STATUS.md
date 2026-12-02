# Pending SQL status (hosted DB `ivtdfioypmzknlhinstg`)

| File | State |
|---|---|
| 20261202900007_hide_example_creators.sql | APPLIED 2026-12-02 (10 example creators unpublished) |
| 20261202900008_rename_example_advertisers.sql | APPLIED 2026-12-02 (20 advertisers renamed; no intro text needed changes) |
| 20261202900009_delete_own_campaign.sql | APPLIED 2026-12-02 (`public.delete_own_campaign`) |
| 20261202900010_directory_rich_metadata.sql | APPLIED 2026-12-02 (user-approved; alters live function `adme_ops.youtube_directory_page` so /creators shows 영상 수 / 총 조회수). The app hides those columns until it is applied. |

None of these are in supabase/migrations (production schema fingerprint gate).
