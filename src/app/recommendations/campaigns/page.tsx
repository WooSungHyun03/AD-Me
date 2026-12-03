import { CampaignMatcher } from "../campaign-matcher";
import { CreatorShell, creatorViewer } from "../creator-shell";

export const metadata = { title: "나와 잘 맞는 캠페인 공고", alternates: { canonical: "/recommendations/campaigns" } };

export default async function Page() {
  const viewer = await creatorViewer();
  return (
    <CreatorShell active="campaigns" title="나와 잘 맞는 캠페인 공고" lead="AI가 내 채널을 분석해 지원할 만한 광고 캠페인을 고르고, 선택한 곳에 지원서를 한 번에 보낼 수 있어요">
      <CampaignMatcher signedIn={viewer.signedIn} isCreator={viewer.isCreator} />
    </CreatorShell>
  );
}
