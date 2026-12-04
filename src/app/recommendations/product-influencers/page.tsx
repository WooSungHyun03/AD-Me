import Link from "next/link";
import { Check } from "lucide-react";
import { RecommendationBrief } from "@/components/recommendation-brief";
import { OutreachSection } from "@/components/outreach-section";
import { CreatorShell } from "../creator-shell";

export const metadata = { title: "광고 상품에 맞는 인플루언서 추천", alternates: { canonical: "/recommendations/product-influencers" } };

export default function Page() {
  return (
    <CreatorShell active="product" title="광고 상품에 맞는 인플루언서 추천" lead="상품 설명과 타깃만 입력하면 알맞은 채널과 추천 이유를 살펴볼 수 있어요">
      <OutreachSection>
        <div className="figma-matching-layout">
          <RecommendationBrief />
          <aside aria-label="추천 기준" className="figma-matching-aside">
            <div className="figma-workspace-panel">
              <h2>추천 기준</h2>
              <ul className="matching-criteria" role="list">
                <li><Check size={18} /><span>상품·타깃과 채널 콘텐츠의 주제 일치</span></li>
                <li><Check size={18} /><span>채널 소유권을 인증한 크리에이터 우선</span></li>
                <li><Check size={18} /><span>공개 프로필과 콘텐츠 제작 조건</span></li>
              </ul>
              <Link href="/creators" className="button outline">크리에이터 둘러보기</Link>
            </div>
          </aside>
        </div>
      </OutreachSection>
    </CreatorShell>
  );
}
