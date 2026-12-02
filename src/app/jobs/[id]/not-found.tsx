import { StatePanel } from "@/components/ui/state";
export default function NotFound() {
  return (
    <StatePanel
      eyebrow="404"
      title="캠페인을 찾을 수 없습니다"
      description="모집이 종료되어 비공개로 바뀌었거나 주소가 잘못되었을 수 있습니다"
      actions={[
        { href: "/jobs", label: "모집 중인 캠페인", primary: true },
        { href: "/creators", label: "크리에이터 탐색" },
      ]}
    />
  );
}
