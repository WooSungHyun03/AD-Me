import { CreatorCollabExperience } from "@/app/creators/collab/experience";
import "@/app/creators/collab/collab.css";
import { CreatorShell } from "../creator-shell";

export const metadata = { title: "나와 잘 맞는 인플루언서", alternates: { canonical: "/recommendations/influencers" } };

export default function Page() {
  return (
    <CreatorShell active="influencers" title="나와 잘 맞는 인플루언서" lead="분야와 스타일이 비슷한 크리에이터를 AI가 검토해 협업 아이디어와 함께 추천해요">
      <CreatorCollabExperience forceCreator />
    </CreatorShell>
  );
}
