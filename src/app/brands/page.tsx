import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { configured, supabase } from "@/lib/supabase";
import {
  brandDirectoryPage,
  brandSearchInput,
  directoryParams,
  directoryURL,
} from "@/lib/marketplace-directory";
import { BrandMark } from "@/components/brand-mark";
import { ExploreTabs } from "@/components/explore-tabs";
export const metadata = {
  title: "광고주 탐색",
  alternates: { canonical: "/brands" },
};
export default async function Brands({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let params = new URLSearchParams(),
    data: null | ReturnType<typeof brandDirectoryPage.parse> = null,
    error = "";
  try {
    params = directoryParams(await searchParams);
    const filters = brandSearchInput(params);
    if (!configured()) throw Error();
    const r = await (
      await supabase()
    ).rpc("brand_directory_page", {
      p_filters: filters,
      p_cursor: params.get("cursor"),
      p_limit: 12,
    });
    if (r.error) throw Error();
    data = brandDirectoryPage.parse(r.data);
  } catch {
    error =
      "광고주를 불러오지 못했습니다. 검색 조건을 확인하거나 다시 시도해주세요";
  }
  return (
    <section className="figma-width brand-directory">
      <ExploreTabs active="brands" />
      <p className="figma-eyebrow">FIND YOUR NEXT BRAND</p>
      <h1 className="page-title">함께할 브랜드를 찾아보세요</h1>
      <p>회사·브랜드·사업 분야·공개 상품과 캠페인으로 검색하세요</p>
      <form action="/brands" method="get" className="directory-search-form">
        <label className="field directory-search-query">
          광고주 검색
          <input
            type="search"
            name="q"
            maxLength={120}
            defaultValue={params.get("q") ?? ""}
            placeholder="회사명, 브랜드명, 상품, 캠페인"
          />
        </label>
        <label className="field">
          사업 분야
          <select name="industry" defaultValue={params.get("industry") ?? ""}>
            <option value="">전체</option>
            {data?.industries.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="field">
          정렬
          <select name="sort" defaultValue={params.get("sort") || "latest"}>
            <option value="latest">최신순</option>
            <option value="name">이름순</option>
          </select>
        </label>
        <button className="button primary">검색</button>
        <Link href="/brands" className="button outline">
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
            전체 데이터 기준 {data!.total}개 광고주
          </p>
          <div className="brand-directory-grid">
            {data!.items.map((b) => (
              <article className="brand-directory-card profile-card" key={b.id}>
                <Link className="profile-card-link" href={"/brands/" + b.id} aria-label={b.brandName + " 광고주 상세 보기"} />
                <div className="profile-card-head">
                  <BrandMark name={b.brandName} industry={b.industry} size={64} logoSrc={b.logoAvailable ? "/api/brands/" + b.id + "/logo" : null} />
                  <div>
                    <h2><Link href={"/brands/" + b.id}>{b.brandName}</Link></h2>
                    <p className="profile-card-industry">
                      <span className="badge">{b.industry}</span>
                      {b.isExample && <span className="posting-badge example">예시 정보</span>}
                    </p>
                  </div>
                </div>
                <p className="profile-card-intro">{b.introduction.slice(0, 120)}</p>
                {b.products.length > 0 && (
                  <ul className="profile-card-tags">
                    {b.products.slice(0, 2).map((product) => <li key={product}>{product}</li>)}
                  </ul>
                )}
                <dl className="profile-card-stats">
                  <div><dt>모집 중 캠페인</dt><dd>{b.campaignCount}개</dd></div>
                  <div><dt>공개 상품</dt><dd>{b.products.length}개</dd></div>
                </dl>
                <span className="profile-card-cta">기업 정보 보기 <ArrowUpRight size={15} aria-hidden="true" /></span>
              </article>
            ))}
          </div>
          {!data!.items.length && (
            <div className="empty">
              <p>조건에 맞는 공개 광고주가 없습니다</p>
              <Link className="button outline" href="/brands">
                전체 광고주 보기
              </Link>
            </div>
          )}
          {(params.has("cursor") || data!.nextCursor) && (
            <nav
              aria-label="광고주 페이지"
              className="inline discovery-pagination"
            >
              {params.has("cursor") && (
                <Link
                  className="button outline"
                  href={directoryURL("/brands", params, { cursor: null })}
                >
                  첫 페이지
                </Link>
              )}
              {data!.nextCursor && (
                <Link
                  className="button outline"
                  href={directoryURL("/brands", params, {
                    cursor: data!.nextCursor,
                  })}
                >
                  다음 광고주
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
