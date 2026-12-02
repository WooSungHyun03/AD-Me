"use client";
import { RouteError } from "@/components/ui/route-error";
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      title="작성 화면을 불러오지 못했습니다"
      backHref="/campaigns"
      backLabel="내 캠페인"
    />
  );
}
