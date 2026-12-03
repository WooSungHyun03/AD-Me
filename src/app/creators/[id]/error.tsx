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
      title="크리에이터 정보를 불러오지 못했습니다"
      backHref="/creators"
      backLabel="크리에이터 탐색"
    />
  );
}
