import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { privateActivityAllowed } from "@/lib/private-activity";
import { ArrowUpRight, ClipboardList } from "lucide-react";
import { configured, supabase } from "@/lib/supabase";
import { jobAccepting, jobDeadline, jobExpiry, jobsSchema } from "./model";

export const metadata = { title: "캠페인", alternates: { canonical: "/jobs" } };

const pageSize = 6;
const currency = new Intl.NumberFormat("ko-KR");

function campaignURL(filters: Record<string, string>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) query.set(key, value);
  const suffix = query.toString();
  return suffix ? "/jobs?" + suffix : "/jobs";
}

export default async function CampaignBoard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (await privateActivityAllowed())
    redirect("/dashboard/activity#active-campaigns");
  const input = await searchParams;
  const response = configured()
    ? await (await supabase()).rpc("marketplace_board")
    : null;
  const parsed = jobsSchema.safeParse(response?.data ?? []);
  const rows = parsed.success ? parsed.data : [];
  const categories = [...new Set(rows.map(({ brief }) => brief.category))].sort(
    (a, b) => a.localeCompare(b, "ko"),
  );
  const category =
    typeof input.category === "string" && categories.includes(input.category)
      ? input.category
      : "";
  const open = input.open === "1" ? "1" : "";
  const exampleBrands = [
    ...new Set(
      rows.flatMap((row) =>
        row.is_example && row.example_brand ? [row.example_brand] : [],
      ),
    ),
  ].sort((a, b) => a.localeCompare(b, "ko"));
  const brand =
    typeof input.brand === "string" && exampleBrands.includes(input.brand)
      ? input.brand
      : "";
  const sort = input.sort === "deadline" ? "deadline" : "";
  const filters = { category, open, sort, brand };
  const active = rows.filter(
    (row) =>
      (!category || row.brief.category === category) &&
      (!brand || row.example_brand === brand) &&
      (!open || jobAccepting(row)),
  );
  if (sort)
    active.sort((a, b) =>
      (jobDeadline(a) ?? "9999").localeCompare(jobDeadline(b) ?? "9999"),
    );

  const totalPages = Math.max(1, Math.ceil(active.length / pageSize));
  const requestedPage =
    typeof input.page === "string" && /^\d{1,6}$/.test(input.page)
      ? Number(input.page)
      : 1;
  const page = Math.min(totalPages, Math.max(1, requestedPage));
  const featured =
    page === 1 ? active.find((row) => jobAccepting(row)) : undefined;

  return (
    <section className="figma-width figma-campaign-board">
      <div className="figma-section-head">
        <div>
          <p className="figma-eyebrow">OPEN FOR COLLABORATION</p>
          <h1>나다운 콘텐츠가 빛날 기회.</h1>
          <p>당신의 채널과 잘 맞는 브랜드의 제안을 만나보세요.</p>
        </div>
        <Link className="button primary" href="/jobs/new">
          캠페인 작성 <span aria-hidden="true">+</span>
        </Link>
      </div>
      {response?.error || !parsed.success ? (
        <p role="alert">
          캠페인을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.
        </p>
      ) : (
        <>
          {featured && (
            <div className="figma-featured-campaign">
              <p className="figma-eyebrow">공개 캠페인</p>
              <h2>{featured.brief.title}</h2>
              <p>
                {featured.brief.product} · {featured.brief.category}
              </p>
              <Link className="button primary" href={"/jobs/" + featured.id}>
                캠페인 자세히 보기 <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
          <nav className="figma-campaign-filters" aria-label="캠페인 필터">
            <Link
              className="button outline"
              aria-current={!category ? "true" : undefined}
              href={campaignURL({ ...filters, category: "" })}
            >
              전체
            </Link>
            {categories.map((value) => (
              <Link
                key={value}
                className="button outline"
                aria-current={category === value ? "true" : undefined}
                href={campaignURL({ ...filters, category: value })}
              >
                {value}
              </Link>
            ))}
            <Link
              className="button ghost"
              aria-current={open ? "true" : undefined}
              href={campaignURL({ ...filters, open: open ? "" : "1" })}
            >
              모집 중만 보기 {open && "✓"}
            </Link>
            <Link
              className="button ghost"
              aria-current={sort ? "true" : undefined}
              href={campaignURL({ ...filters, sort: sort ? "" : "deadline" })}
            >
              {sort ? "마감 임박순 ✓" : "마감 임박순"}
            </Link>
          </nav>
          {exampleBrands.length > 0 && (
            <details className="ops-row">
              <summary>
                {brand || "가상 광고사로 보기"} · {exampleBrands.length}곳
              </summary>
              <p>
                광고사와 캠페인은 서비스 이용 방법을 보여주는 가상 예시입니다.
              </p>
              <nav
                className="figma-campaign-filters"
                aria-label="가상 광고사 필터"
              >
                <Link href={campaignURL({ ...filters, brand: "" })}>
                  모든 광고사
                </Link>
                {exampleBrands.map((name) => (
                  <Link
                    key={name}
                    href={campaignURL({ ...filters, open: "", brand: name })}
                  >
                    {name}
                  </Link>
                ))}
              </nav>
            </details>
          )}
          {!active.length ? (
            <div className="marketplace-empty">
              <ClipboardList aria-hidden="true" size={28} />
              <h2>표시할 캠페인이 없습니다.</h2>
              {category || open || brand ? (
                <Link href="/jobs" className="button outline">
                  필터 초기화
                </Link>
              ) : (
                <Link href="/creators" className="button outline">
                  YouTube 채널 탐색
                </Link>
              )}
            </div>
          ) : (
            <ul className="campaign-gallery">
              {active
                .slice((page - 1) * pageSize, page * pageSize)
                .map((row, index) => (
                  <li key={row.id} className="campaign-gallery-card">
                    <Link
                      className="campaign-gallery-image"
                      href={"/jobs/" + row.id}
                      aria-label={row.brief.title + " 상세 보기"}
                    >
                      <Image
                        src={
                          index % 2
                            ? "/brand/figma/editorial.png"
                            : "/brand/figma/creator-editorial.png"
                        }
                        alt=""
                        width={640}
                        height={400}
                      />
                      <span className="campaign-status">
                        {row.is_example
                          ? "운영자 제작 예시"
                          : jobAccepting(row)
                            ? "모집 중"
                            : row.status === "draft"
                              ? "작성 중"
                              : "모집 종료"}
                      </span>
                    </Link>
                    <div className="campaign-gallery-content">
                      <p className="campaign-category">
                        {row.brief.category} · {row.brief.format}
                      </p>
                      <h2>
                        <Link href={"/jobs/" + row.id}>{row.brief.title}</Link>
                      </h2>
                      <p>
                        {row.is_example ? row.example_brand : row.brief.product}
                      </p>
                      {jobDeadline(row) && (
                        <p>{jobExpiry(jobDeadline(row)!)} 마감</p>
                      )}
                      <div className="campaign-gallery-footer">
                        <span>
                          광고 예산
                          <strong>
                            {currency.format(row.brief.budget_krw)}원
                          </strong>
                        </span>
                        <Link
                          className="button outline"
                          href={"/jobs/" + row.id}
                        >
                          상세 보기{" "}
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
            </ul>
          )}
          {totalPages > 1 && (
            <nav aria-label="캠페인 페이지" className="figma-campaign-filters">
              {page > 1 && (
                <Link
                  className="button outline"
                  href={campaignURL({ ...filters, page: String(page - 1) })}
                >
                  이전
                </Link>
              )}
              <span>
                {page} / {totalPages}
              </span>
              {page < totalPages && (
                <Link
                  className="button outline"
                  href={campaignURL({ ...filters, page: String(page + 1) })}
                >
                  다음
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
