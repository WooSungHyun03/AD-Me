import Link from "next/link";
import { configured, supabase } from "@/lib/supabase";
import {
  brandDirectoryPage,
  brandSearchInput,
  directoryParams,
  directoryURL,
} from "@/lib/marketplace-directory";
import { BrandMark } from "@/components/brand-mark";
import { ExploreTabs } from "@/components/explore-tabs";
import { brandIdentity, directoryQuery } from "@/lib/brand-identity";
import { companyDetailsSchema, type CompanyDetails } from "@/lib/company-info";
import "./brands.css";
export const metadata = {
  title: "광고주 탐색",
  alternates: { canonical: "/brands" },
};
export default async function Brands({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const details = new Map<string, CompanyDetails>();
  let params = new URLSearchParams(),
    data: null | ReturnType<typeof brandDirectoryPage.parse> = null,
    error = "";
  try {
    params = directoryParams(await searchParams);
    const filters = brandSearchInput(params);
    if (!configured()) throw Error();
    const db = await supabase();
    const r = await directoryQuery(
      (f) => db.rpc("brand_directory_page", { p_filters: f, p_cursor: params.get("cursor"), p_limit: 12 }),
      filters,
    );
    if (r.error) throw Error();
    data = brandDirectoryPage.parse(r.data);
    // Company facts (tagline, location, size) come from the brand profile; missing rows just render without them.
    const rows = await db.from("brand_profiles").select("id,details").in("id", data.items.map((b) => b.id));
    for (const row of rows.data ?? []) {
      const parsed = companyDetailsSchema.safeParse(row.details ?? {});
      if (parsed.success) details.set(row.id, parsed.data);
    }
  } catch {
    error =
      "광고주를 불러오지 못했습니다. 검색 조건을 확인하거나 다시 시도해주세요";
  }
  return (
    <section className="figma-width brand-directory">
      <ExploreTabs active="brands" />
      <header className="brand-directory-head">
        <h1 className="page-title">함께할 브랜드를 찾아보세요</h1>
        <p>업종과 위치, 모집 중인 캠페인을 보고 협업할 기업을 골라보세요</p>
      </header>
      <form action="/brands" method="get" className="brand-search" role="search">
        <label>
          기업 검색
          <input type="search" name="q" maxLength={120} defaultValue={params.get("q") ?? ""} placeholder="회사명, 브랜드명, 상품, 캠페인" />
        </label>
        <label>
          업종
          <select name="industry" defaultValue={params.get("industry") ?? ""}>
            <option value="">전체</option>
            {data?.industries.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          정렬
          <select name="sort" defaultValue={params.get("sort") || "latest"}>
            <option value="latest">최신순</option>
            <option value="name">이름순</option>
          </select>
        </label>
        <button className="button primary">검색</button>
      </form>
      {error ? (
        <p role="alert" className="notice">
          {error}
        </p>
      ) : (
        <>
          <p className="brand-count" role="status">
            기업 {data!.total}곳{(params.get("q") || params.get("industry")) && <> · <Link href="/brands">조건 초기화</Link></>}
          </p>
          <div className="company-grid">
            {data!.items.map((b) => {
              const info = details.get(b.id);
              const identity = brandIdentity(b.brandName);
              const meta = [b.industry, info?.location, info?.size, info?.founded ? `${info.founded}년 설립` : null].filter(Boolean);
              return (
                <article className="company-card" key={b.id}>
                  <Link className="company-card-link" href={"/brands/" + b.id} aria-label={b.brandName + " 기업 정보"} />
                  <div className="company-body">
                    <div className="company-head">
                      <BrandMark name={b.brandName} industry={b.industry} size={56} logoSrc={b.logoAvailable ? "/api/brands/" + b.id + "/logo" : null} />
                      <div>
                        <h2>{b.brandName}</h2>
                        {identity && <small>{identity.english}</small>}
                      </div>
                    </div>
                    <p className="company-tagline">{info?.tagline ?? b.introduction}</p>
                    <ul className="company-meta">{meta.map((item) => <li key={String(item)}>{item}</li>)}</ul>
                    <div className="company-foot">
                      <span className={b.campaignCount ? "company-open" : "company-open none"}>{b.campaignCount ? `모집 중 캠페인 ${b.campaignCount}개` : "모집 중인 캠페인 없음"}</span>
                      {b.products.length > 0 && <span className="company-products">상품 {b.products.length}</span>}
                    </div>
                  </div>
                </article>
              );
            })}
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
