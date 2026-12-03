import { PageSkeleton } from "@/components/ui/state";
export default function Loading() {
  return <PageSkeleton kind="list" label="캠페인 목록을 불러오는 중" />;
}
