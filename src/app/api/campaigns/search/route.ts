import { apiRoute, fail, failDatabase } from "@/lib/api";
import { configured, supabase } from "@/lib/supabase";
import { directoryQuery } from "@/lib/brand-identity";
import {
  campaignDirectoryPage,
  campaignSearchInput,
} from "@/lib/marketplace-directory";
export const GET = apiRoute("campaigns.search", async (req) => {
  const p = new URL(req.url).searchParams;
  for (const key of p.keys())
    if (
      ![
        "q",
        "category",
        "brand",
        "minBudget",
        "maxBudget",
        "open",
        "sort",
        "cursor",
      ].includes(key) ||
      p.getAll(key).length !== 1
    )
      fail("검색 조건을 확인해주세요", 422);
  let filters;
  try {
    filters = campaignSearchInput(p);
  } catch {
    fail("검색 조건을 확인해주세요", 422);
  }
  if (!configured()) fail("캠페인 검색 연결을 준비 중입니다", 503);
  const db = await supabase();
  const result = await directoryQuery(
    (f) => db.rpc("campaign_directory_page", { p_filters: f, p_cursor: p.get("cursor"), p_limit: 12 }),
    filters,
  );
  if (result.error) failDatabase(result.error, "캠페인 검색에 실패했습니다");
  const data = campaignDirectoryPage.safeParse(result.data);
  if (!data.success) fail("캠페인 검색 결과를 확인하지 못했습니다", 503);
  return Response.json(data.data, { headers: { "Cache-Control": "no-store" } });
});
