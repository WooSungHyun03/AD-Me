import Link from "next/link";
import { Check } from "lucide-react";
import { currentUser, supabase } from "@/lib/supabase";
import { RecommendationBrief } from "@/components/recommendation-brief";
import { CreatorCollabExperience } from "@/app/creators/collab/experience";
import { CampaignMatcher } from "./campaign-matcher";
import { CreatorMatchList } from "./creator-match-list";
import "@/app/creators/collab/collab.css";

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
      <p>계정 역할에 맞는 추천을 시작하고, 언제든 다른 탐색 모드로 전환할 수 있어요</p>
      <nav className="ia-mode-switch" aria-label="추천 방식">
        <Link href="/recommendations?mode=advertiser" aria-current={selected === "advertiser" ? "page" : undefined}><strong>광고주</strong><span>광고를 맡길 YouTube 크리에이터 찾기</span></Link>
        <Link href="/recommendations?mode=creator" aria-current={selected === "creator" ? "page" : undefined}><strong>인플루언서</strong><span>함께 협업할 크리에이터 찾기</span></Link>
      </nav>
      {selected === "advertiser" ? <>
        <div className="ia-recommend-heading"><h2>1. 해당 광고 아이템과 잘 맞는 인플루언서</h2><p>상품 설명과 타깃만 입력하면 알맞은 채널과 추천 이유를 살펴볼 수 있어요</p></div>
        <div className="figma-matching-layout"><RecommendationBrief /><aside aria-label="추천 기준" className="figma-matching-aside"><div className="figma-workspace-panel"><h2>추천 기준</h2><ul className="matching-criteria" role="list"><li><Check size={18} /><span>상품·타깃과 채널 콘텐츠의 주제 일치</span></li><li><Check size={18} /><span>채널 소유권을 인증한 크리에이터 우선</span></li><li><Check size={18} /><span>공개 프로필과 콘텐츠 제작 조건</span></li></ul><Link href="/creators" className="button outline">크리에이터 둘러보기</Link></div></aside></div>
      </> : <>
        <nav className="ia-mode-switch" aria-label="인플루언서 추천 항목">
          <a href="#rec-influencers"><strong>1. 인플루언서</strong><span>나와 잘 맞는 인플루언서</span></a>
          <a href="#rec-collabs"><strong>2. 협업공고</strong><span>나와 잘 맞는 협업공고</span></a>
          <a href="#rec-brands"><strong>3. 광고주</strong><span>나와 잘 맞는 광고주</span></a>
          <a href="#rec-campaigns"><strong>4. 캠페인 공고</strong><span>나와 잘 맞는 캠페인 공고</span></a>
        </nav>
        <div id="rec-influencers" className="ia-recommend-heading"><h2>1. 나와 잘 맞는 인플루언서</h2><p>분야와 스타일이 비슷한 크리에이터를 찾아 함께 영상을 만들어보세요</p></div>
        <CreatorCollabExperience forceCreator />
        <div id="rec-collabs" className="ia-recommend-heading"><h2>2. 나와 잘 맞는 인플루언서 협업공고</h2><p>내 채널과 분야가 맞는 다른 크리에이터의 협업 모집을 골라드려요</p></div>
        <CreatorMatchList kind="collabs" signedIn={Boolean(user)} isCreator={role === "creator"} />
        <div id="rec-brands" className="ia-recommend-heading"><h2>3. 나와 잘 맞는 광고주</h2><p>내 채널의 분야와 어울리는 브랜드를 찾아드려요</p></div>
        <CreatorMatchList kind="brands" signedIn={Boolean(user)} isCreator={role === "creator"} />
        <div id="rec-campaigns" className="ia-recommend-heading"><h2>4. 나와 잘 맞는 캠페인 공고</h2><p>AI가 내 채널을 분석해 지원할 만한 광고 캠페인을 추천하고, 선택한 곳에 지원서를 한 번에 보낼 수 있어요</p></div>
        <CampaignMatcher signedIn={Boolean(user)} isCreator={role === "creator"} />
      </>}
    </section>
  );
}
