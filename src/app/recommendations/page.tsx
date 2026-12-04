import Link from "next/link";
import { Check } from "lucide-react";
import { currentUser, supabase } from "@/lib/supabase";
import { RecommendationBrief } from "@/components/recommendation-brief";
import { OutreachSection } from "@/components/outreach-section";

export const metadata = {
  title: "AI 추천",
  alternates: { canonical: "/recommendations" },
};

export default async function Recommendations({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await currentUser();
  let role = "";
  if (user) {
    try {
      const { data } = await (await supabase()).from("profiles").select("role").eq("id", user.id).maybeSingle();
      role = data?.role ?? "";
    } catch { role = ""; }
  }
  const query = await searchParams;
  const selected = query.mode === "creator" || query.mode === "advertiser" ? query.mode : role === "creator" ? "creator" : "advertiser";
  return (
    <section className="figma-width ia-recommendations">
      <p className="figma-eyebrow">AD ME MATCHING</p>
      <h1 className="page-title">누구와 함께하고 싶나요?</h1>
      <p>어떤 계정이든 원하는 쪽을 골라 바로 추천받을 수 있어요</p>
      <nav className="ia-mode-switch" aria-label="추천 방식">
        <Link href="/recommendations?mode=advertiser" aria-current={selected === "advertiser" ? "page" : undefined}><strong>광고주</strong><span>광고를 맡길 YouTube 크리에이터 찾기</span></Link>
        <Link href="/recommendations?mode=creator" aria-current={selected === "creator" ? "page" : undefined}><strong>인플루언서</strong><span>함께 협업할 크리에이터 찾기</span></Link>
      </nav>
      {selected === "advertiser" ? <>
        <div className="ia-recommend-heading"><h2>1. 해당 광고 아이템과 잘 맞는 인플루언서</h2><p>상품 설명과 타깃만 입력하면 알맞은 채널과 추천 이유를 살펴볼 수 있어요</p></div>
        <OutreachSection><div className="figma-matching-layout"><RecommendationBrief /><aside aria-label="추천 기준" className="figma-matching-aside"><div className="figma-workspace-panel"><h2>추천 기준</h2><ul className="matching-criteria" role="list"><li><Check size={18} /><span>상품·타깃과 채널 콘텐츠의 주제 일치</span></li><li><Check size={18} /><span>채널 소유권을 인증한 크리에이터 우선</span></li><li><Check size={18} /><span>공개 프로필과 콘텐츠 제작 조건</span></li></ul><Link href="/creators" className="button outline">크리에이터 둘러보기</Link></div></aside></div></OutreachSection>
      </> : <>
        <div className="ia-recommend-heading"><h2>인플루언서 AI 추천</h2><p>조건을 정하면 그 조건에 맞는 목록 안에서 AI가 내 채널 기준으로 골라드려요</p></div>
        <nav className="ia-mode-switch" aria-label="인플루언서 추천 항목">
          <Link href="/recommendations/ad-partners"><strong>1. AI기반 광고사 및 캠페인 추천</strong><span>조건에 맞는 광고주·캠페인 공고 중 내 채널과 맞는 곳</span></Link>
          <Link href="/recommendations/creator-partners"><strong>2. AI기반 인플루언서 및 협업 추천</strong><span>조건에 맞는 크리에이터·협업 모집 중 내 채널과 맞는 곳</span></Link>
        </nav>
      </>}
    </section>
  );
}
