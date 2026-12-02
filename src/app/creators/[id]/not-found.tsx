import { StatePanel } from "@/components/ui/state";
export default function NotFound() {
  return (
    <StatePanel
      eyebrow="404"
      title="크리에이터를 찾을 수 없습니다"
      description="비공개로 전환되었거나 삭제된 프로필일 수 있습니다. 다른 크리에이터를 탐색해보세요"
      actions={[
        { href: "/creators", label: "크리에이터 탐색", primary: true },
        { href: "/saved-searches", label: "저장한 검색" },
      ]}
    />
  );
}
