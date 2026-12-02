import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { currentUser, supabase } from "@/lib/supabase";
import { StartChatButton } from "@/components/start-chat-button";
import { CampaignCards } from "@/components/campaign-cards";
import { ArrowUpRight, PackageOpen } from "lucide-react";
import { PostingLayout, PostingSections } from "@/components/posting-layout";
import { jobAccepting } from "@/app/jobs/model";
import Image from "next/image";
import { BrandMark } from "@/components/brand-mark";
import { brandCover, brandPhotoCredit } from "@/lib/brand-cover";
import "../brands.css";
import { companyDetailsSchema } from "@/lib/company-info";
import { safeHttpsLink } from "@/lib/social-links";
import {
  brandDirectoryPage,
  campaignDirectoryPage,
} from "@/lib/marketplace-directory";
export const metadata = {
  title: "광고주 프로필",
  robots: { index: false, follow: false },
};
export default async function Brand({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await supabase();
  const r = await db.rpc("brand_directory_page", {
    p_filters: { id },
    p_limit: 1,
  });
  const data = brandDirectoryPage.safeParse(r.data);
  if (r.error || !data.success || !data.data.items.length) notFound();
  const b = data.data.items[0];
  const result = await db.rpc("campaign_directory_page", {
    p_filters: { brand: b.brandName, open: true },
    p_limit: 12,
  });
  const campaigns = campaignDirectoryPage.safeParse(result.data);
  const user = await currentUser();
  const rows = campaigns.success ? campaigns.data.items : [];
  const openRows = rows.filter((row) => jobAccepting(row));
  const budgets = rows.map((row) => row.brief.budget_krw);
  const uniq = (values: string[]) => [...new Set(values)];
  const categories = uniq(rows.map((row) => row.brief.category));
  const formats = uniq(rows.map((row) => row.brief.format));
  const man = (n: number) => `${(n / 10000).toLocaleString("ko-KR")}만원`;
  const first = openRows[0] ?? rows[0];
  const company = companyDetailsSchema.safeParse((await db.from("brand_profiles").select("details").eq("id", id).maybeSingle()).data?.details ?? {});
  const info = company.success ? company.data : {};
  const facts = [
    info.founded ? ["설립", `${info.founded}년`] : null,
    info.size ? ["규모", info.size] : null,
    info.location ? ["위치", info.location] : null,
    ["업종", b.industry],
  ].filter((row): row is string[] => Boolean(row));
  const site = info.website ? safeHttpsLink(info.website) : null;
  const list = (title: string, items?: string[]) => items?.length ? { title, items } : null;
  const cover = brandCover(b.brandName, b.industry);
  const credit = cover ? brandPhotoCredit(cover.key) : null;
  return (
    <PostingLayout
      cover={cover && (
        <figure className="brand-hero-cover">
          <Image src={cover.src} alt="" width={1280} height={500} sizes="(max-width: 1320px) 100vw, 1320px" priority />
          {credit && <figcaption>사진 · <a href={credit.href} target="_blank" rel="noreferrer noopener">{credit.author}</a></figcaption>}
        </figure>
      )}
      backHref="/brands"
      backLabel="광고주 목록"
      eyebrow="기업 정보"
      title={b.brandName}
      status={{ label: openRows.length ? `모집 중 캠페인 ${openRows.length}개` : "현재 모집 중인 캠페인 없음", open: openRows.length > 0 }}
      poster={{
        name: info.tagline ?? b.industry,
        sub: info.tagline ? b.industry : undefined,
        mark: <BrandMark name={b.brandName} industry={b.industry} size={72} logoSrc={b.logoAvailable ? "/api/brands/" + id + "/logo" : null} />,
      }}
      chips={uniq([b.industry, ...categories, ...formats]).slice(0, 8)}
      facts={[
        { label: "업종", value: b.industry },
        { label: "모집 중 캠페인", value: `${openRows.length}개` },
        { label: "공개 상품", value: `${b.products.length}개` },
        { label: "광고 예산", value: budgets.length ? (Math.min(...budgets) === Math.max(...budgets) ? man(budgets[0]) : `${man(Math.min(...budgets))} ~ ${man(Math.max(...budgets))}`) : "캠페인별 안내" },
        { label: "주요 협업 형식", value: formats.slice(0, 2).join(" · ") || "캠페인별 안내" },
      ]}
      action={first ? <StartChatButton context="campaign" target={first.id} signedIn={Boolean(user)} /> : <p>문의는 공개 캠페인이 열리면 가능해요</p>}
      note="채팅 문의는 이 광고주의 캠페인에서 시작되며, 연락처는 대화에서 서로 합의한 뒤 나누세요"
    >
      <PostingSections lead={[{ title: "기업 소개", body: b.introduction || "공개된 기업 소개가 없습니다" }]} />
      <section className="posting-block" aria-label="기업 정보">
        <h2>기업 정보</h2>
        <dl className="company-facts">
          {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          {site && <div><dt>홈페이지</dt><dd><a href={site.href} target="_blank" rel="noreferrer noopener">{site.href.replace(/^https:\/\//, "")}</a></dd></div>}
        </dl>
      </section>
      <PostingSections
        lead={[
          list("브랜드가 중요하게 생각하는 것", info.values),
          list("함께하고 싶은 크리에이터", info.wanted),
          list("협업 혜택", info.benefits),
        ].filter((x): x is { title: string; items: string[] } => Boolean(x))}
      />
      <section className="posting-block">
        <h2>공개 상품</h2>
        {b.products.length ? <ul className="posting-products">{b.products.map((product) => <li key={product}><PackageOpen size={18} />{product}</li>)}</ul> : <p>아직 공개된 상품이 없습니다</p>}
      </section>
      <section className="posting-block">
        <h2>모집 중인 캠페인 <small>{openRows.length}개</small></h2>
        {result.error || !campaigns.success ? <p role="alert">캠페인을 불러오지 못했습니다</p> : rows.length ? <CampaignCards rows={rows} heading="h3" /> : <p>현재 공개된 캠페인이 없습니다</p>}
        <p><Link className="button outline" href={"/jobs?brand=" + encodeURIComponent(b.brandName) + "&open=1"}>전체 캠페인 보기 <ArrowUpRight size={16} /></Link></p>
      </section>
    </PostingLayout>
  );
}
