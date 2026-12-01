import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { z } from "zod";
import { currentUser, supabase } from "@/lib/supabase";
import { StartChatButton } from "@/components/start-chat-button";
import { brandCover } from "@/lib/brand-media";
import { CampaignCards } from "@/components/campaign-cards";
import { ArrowLeft, ArrowUpRight, PackageOpen } from "lucide-react";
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
    p_limit: 6,
  });
  const campaigns = campaignDirectoryPage.safeParse(result.data);
  const cover = brandCover(b.brandName, b.industry);
  const user = await currentUser();
  return (
    <section className="figma-width ia-brand-page">
      <Link className="ia-back-link" href="/brands"><ArrowLeft size={16} /> 광고주 목록</Link>
      <header className="ia-brand-hero">
        {cover ? <Image className="ia-brand-cover" src={cover.src} alt={cover.alt} width={1400} height={560} priority /> : <div className="ia-brand-cover ia-brand-cover-empty" aria-hidden="true" />}
        <div className="ia-brand-profile">
          {b.logoAvailable ? <Image className="ia-brand-logo" unoptimized src={"/api/brands/" + id + "/logo"} width={88} height={88} alt={b.brandName + " 로고"} /> : <span className="ia-brand-logo ia-brand-monogram" aria-hidden="true">{b.brandName.slice(0, 1)}</span>}
          <div><p className="figma-eyebrow">{b.industry}</p><h1>{b.brandName}</h1><p>{b.introduction || "공개된 브랜드 소개가 없습니다"}</p></div>
          {campaigns.success && campaigns.data.items[0] && <div className="ia-contact"><StartChatButton context="campaign" target={campaigns.data.items[0].id} signedIn={Boolean(user)} /></div>}
        </div>
      </header>
      <section className="ia-brand-section">
        <div className="ia-section-intro"><p className="figma-eyebrow">PRODUCTS</p><h2>공개 상품</h2><p>브랜드가 소개하는 제품과 서비스</p></div>
        {b.products.length ? <ul className="ia-product-grid">{b.products.map((product) => <li key={product}><PackageOpen size={20} /><span>{product}</span></li>)}</ul> : <p className="ia-empty">아직 공개된 상품이 없습니다</p>}
      </section>
      <section className="ia-brand-section">
        <div className="ia-section-intro ia-section-row"><div><p className="figma-eyebrow">OPEN CAMPAIGNS</p><h2>모집 중인 캠페인</h2><p>이 브랜드와 함께할 기회를 살펴보세요</p></div><Link className="button outline" href={"/jobs?brand=" + encodeURIComponent(b.brandName) + "&open=1"}>전체 캠페인 보기 <ArrowUpRight size={16} /></Link></div>
        {result.error || !campaigns.success ? <p role="alert">캠페인을 불러오지 못했습니다</p> : campaigns.data.items.length ? <CampaignCards rows={campaigns.data.items} heading="h3" /> : <p className="ia-empty">현재 공개된 캠페인이 없습니다</p>}
      </section>
    </section>
  );
}
