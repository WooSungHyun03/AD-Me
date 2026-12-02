import { StatePanel } from "@/components/ui/state";
export default function NotFound() {
  return (
    <StatePanel
      eyebrow="404"
      title="캠페인을 찾을 수 없습니다"
      description="본인 계정의 캠페인만 열 수 있습니다. 로그인 계정을 확인하거나 새 캠페인을 만들어보세요"
      actions={[
        { href: "/campaigns/new", label: "새 캠페인 만들기", primary: true },
        { href: "/campaigns", label: "내 캠페인" },
      ]}
    />
  );
}
