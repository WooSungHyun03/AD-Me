import { StatePanel } from "@/components/ui/state";
export default function NotFound() {
  return (
    <StatePanel
      eyebrow="404"
      title="찾으시는 페이지가 없습니다"
      description="주소가 바뀌었거나 삭제된 페이지일 수 있습니다. 아래에서 원하는 곳으로 이동하세요"
      actions={[
        { href: "/creators", label: "크리에이터 탐색", primary: true },
        { href: "/jobs", label: "캠페인 보기" },
        { href: "/", label: "홈으로" },
      ]}
    />
  );
}
