import { CreatorShell, creatorViewer } from "../creator-shell";
import { PartnerSearch } from "../partner-search";

export const metadata = { title: "AI기반 광고사 및 캠페인 추천", alternates: { canonical: "/recommendations/ad-partners" } };

export default async function Page() {
  const viewer = await creatorViewer();
  return (
    <CreatorShell active="ad" title="AI기반 광고사 및 캠페인 추천" lead="분야·형식·예산 조건을 정하면, 그 조건에 맞는 광고사와 캠페인 공고 중에서 AI가 내 유튜브 채널과 잘 맞는 곳을 골라드려요">
      <PartnerSearch mode="ad" signedIn={viewer.signedIn} isCreator={viewer.isCreator} canApply={viewer.canApply} />
    </CreatorShell>
  );
}
