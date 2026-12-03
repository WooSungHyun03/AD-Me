import { CreatorMatchList } from "../creator-match-list";
import { CreatorShell, creatorViewer } from "../creator-shell";

export const metadata = { title: "나와 잘 맞는 광고주", alternates: { canonical: "/recommendations/brands" } };

export default async function Page() {
  const viewer = await creatorViewer();
  return (
    <CreatorShell active="brands" title="나와 잘 맞는 광고주" lead="내 채널 주소를 넣으면 AI가 브랜드의 업종·상품·모집 캠페인을 보고 어울리는 광고주를 골라줘요">
      <CreatorMatchList kind="brands" signedIn={viewer.signedIn} isCreator={viewer.isCreator} />
    </CreatorShell>
  );
}
