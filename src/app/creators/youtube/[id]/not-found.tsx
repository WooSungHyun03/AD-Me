import { StatePanel } from "@/components/ui/state";
export default function NotFound() {
  return (
    <StatePanel
      eyebrow="404"
      title="찾으시는 페이지가 없습니다"
      description="채널 ID를 확인하거나, 목록에서 수집된 YouTube 채널을 선택해주세요"
      actions={[{ href: "/creators", label: "채널 목록", primary: true }]}
    />
  );
}
