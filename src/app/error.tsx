"use client";
import { RouteError } from "@/components/ui/route-error";
export default function ErrorPage({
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
      title="잠시 연결이 원활하지 않습니다"
      description="요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요"
    />
  );
}
