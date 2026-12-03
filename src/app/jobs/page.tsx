import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { configured, supabase } from "@/lib/supabase";
import {
  campaignDirectoryPage,
  campaignSearchInput,
  directoryParams,
  directoryURL,
} from "@/lib/marketplace-directory";
import { directoryQuery } from "@/lib/brand-identity";
import { ExploreTabs } from "@/components/explore-tabs";
import { CampaignCards } from "@/components/campaign-cards";
export const metadata = {
  title: "캠페인",
  description: "광고주가 올린 YouTube 광고 캠페인을 분야와 예산별로 찾아보세요.",
  alternates: { canonical: "/jobs" },
};
export default async function CampaignBoard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let params = new URLSearchParams(),
    data: null | ReturnType<typeof campaignDirectoryPage.parse> = null,
    error = "";
  try {
    params = directoryParams(await searchParams);
    const filters = campaignSearchInput(params);
    if (!configured()) throw Error();
    const db = await supabase();
    const result = await directoryQuery(
      (f) => db.rpc("campaign_directory_page", { p_filters: f, p_cursor: params.get("cursor"), p_limit: 12 }),
      filters,
    );
    if (result.error) throw Error();
    data = campaignDirectoryPage.parse(result.data);
  } catch {
    error =
      "캠페인을 불러오지 못했습니다. 검색 조건을 확인하거나 다시 시도해주세요";
  }
  const query = (key: string) => params.get(key) ?? "";
  return (
    <section className="figma-width figma-campaign-board">
      <ExploreTabs active="campaigns" />
      <div className="figma-section-head">
        <div>
          <p className="figma-eyebrow">CAMPAIGN DIRECTORY</p>
          <h1>나다운 콘텐츠가 빛날 기회</h1>
          <p>상품과 광고 분야, 예산에 맞는 캠페인을 찾아보세요</p>
        </div>
        <Link className="button primary" href="/campaigns/new">
          캠페인 작성 <span aria-hidden="true">+</span>
        </Link>
      </div>
      <form method="get" action="/jobs" className="directory-search-form">
        <label className="field directory-search-query">
          캠페인 검색
          <input
            type="search"
            name="q"
            maxLength={120}
            defaultValue={query("q")}
            placeholder="캠페인, 광고주, 상품, 모집 조건"
          />
        </label>
        <label className="field">
          광고 분야
          <select name="category" defaultValue={query("category")}>
            <option value="">전체</option>
            {data?.categories.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="field">
          광고주
          <select name="brand" defaultValue={query("brand")}>
            <option value="">전체</option>
            {data?.brands.map((v) => (
              <option value={v.id} key={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          최소 예산 (원)
          <input
            type="number"
            name="minBudget"
            min={0}
            max={100000000}
            defaultValue={query("minBudget")}
          />
        </label>
        <label className="field">
          최대 예산 (원)
          <input
            type="number"
            name="maxBudget"
            min={0}
            max={100000000}
            defaultValue={query("maxBudget")}
          />
        </label>
        <label className="field">
          정렬
          <select name="sort" defaultValue={query("sort") || "latest"}>
            <option value="latest">최신순</option>
            <option value="deadline">마감 임박순</option>
            <option value="budget_low">예산 낮은순</option>
            <option value="budget_high">예산 높은순</option>
          </select>
        </label>
        <label className="inline">
          <input
            type="checkbox"
            name="open"
            value="1"
            defaultChecked={query("open") === "1"}
          />
          모집 중만 보기
        </label>
        <button className="button primary">검색</button>
        <Link href="/jobs" className="button outline">
          필터 초기화
        </Link>
      </form>
      {error ? (
        <p role="alert" className="notice">
          {error}
        </p>
      ) : (
        <>
          <p className="directory-result-count" role="status">
            조건에 맞는 캠페인 {data!.total.toLocaleString("ko-KR")}개
          </p>
          {!data!.items.length ? (
            <div className="marketplace-empty">
              <ClipboardList aria-hidden="true" />
              <h2>조건에 맞는 캠페인이 없습니다</h2>
              <Link href="/jobs" className="button outline">
                전체 캠페인 보기
              </Link>
            </div>
          ) : (
            <CampaignCards rows={data!.items} />
          )}
          {(params.has("cursor") || data!.nextCursor) && (
            <nav
              className="inline discovery-pagination"
              aria-label="캠페인 페이지"
            >
              {params.has("cursor") && (
                <Link
                  className="button outline"
                  href={directoryURL("/jobs", params, { cursor: null })}
                >
                  첫 페이지
                </Link>
              )}
              {data!.nextCursor && (
                <Link
                  className="button outline"
                  href={directoryURL("/jobs", params, {
                    cursor: data!.nextCursor,
                  })}
                >
                  다음 캠페인
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
