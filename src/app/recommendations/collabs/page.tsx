import { CreatorMatchList } from "../creator-match-list";
import { CreatorShell, creatorViewer } from "../creator-shell";

export const metadata = { title: "나와 잘 맞는 인플루언서 협업공고", alternates: { canonical: "/recommendations/collabs" } };

export default async function Page() {
  const viewer = await creatorViewer();
  return (
    <CreatorShell active="collabs" title="나와 잘 맞는 인플루언서 협업공고" lead="내 채널 주소를 넣으면 AI가 모집 중인 협업공고를 읽고 잘 맞는 곳을 골라 이유와 함께 알려줘요">
      <CreatorMatchList kind="collabs" signedIn={viewer.signedIn} isCreator={viewer.isCreator} />
    </CreatorShell>
  );
}
