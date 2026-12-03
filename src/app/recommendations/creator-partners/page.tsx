import { CreatorCollabExperience } from "@/app/creators/collab/experience";
import "@/app/creators/collab/collab.css";
import { CreatorShell, creatorViewer } from "../creator-shell";
import { PartnerSearch } from "../partner-search";

export const metadata = { title: "AI기반 인플루언서 및 협업 추천", alternates: { canonical: "/recommendations/creator-partners" } };

export default async function Page() {
  const viewer = await creatorViewer();
  return (
    <CreatorShell active="creator" title="AI기반 인플루언서 및 협업 추천" lead="분야·형식 조건에 맞는 협업 모집 공고와 크리에이터 중에서 AI가 내 유튜브 채널과 잘 맞는 상대를 골라드려요">
      <PartnerSearch mode="creator" signedIn={viewer.signedIn} isCreator={viewer.isCreator} canApply={viewer.canApply}>
        <h2 className="cm-sub">AI 추천 인플루언서</h2>
        <CreatorCollabExperience forceCreator />
      </PartnerSearch>
    </CreatorShell>
  );
}
