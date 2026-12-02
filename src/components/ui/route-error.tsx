"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

/** Shared body for every route-group error.tsx: focus moves to the heading, retry and an exit are offered. */
export function RouteError({
  error,
  reset,
  title = "페이지를 불러오지 못했습니다",
  description = "일시적인 연결 문제일 수 있습니다. 다시 시도해도 계속되면 목록으로 돌아가 주세요",
  backHref = "/",
  backLabel = "홈으로",
}: {
  error?: Error & { digest?: string };
  reset: () => void;
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="wrap ui-state" role="alert">
      <p className="ui-state-eyebrow">오류</p>
      <h1 className="ui-state-title" tabIndex={-1} ref={heading}>
        {title}
      </h1>
      <p className="ui-state-desc">{description}</p>
      {error?.digest && (
        <p className="ui-state-code">문의 시 참고 코드: {error.digest}</p>
      )}
      <div className="ui-state-actions">
        <button type="button" className="button primary" onClick={() => reset()}>
          다시 시도
        </button>
        <Link className="button outline" href={backHref}>
          {backLabel}
        </Link>
        <Link className="button ghost" href="/help">
          도움말·문의
        </Link>
      </div>
    </section>
  );
}
