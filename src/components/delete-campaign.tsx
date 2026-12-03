"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Two-step confirmation inside the page (no browser dialogs). The server refuses campaigns that have
// proposals or applications and explains why; the owner is then pointed to closing recruitment.
export function DeleteCampaign({
  id,
  title,
  redirectTo,
  compact = false,
}: {
  id: string;
  title?: string;
  redirectTo?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  async function remove() {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/campaigns?id=" + encodeURIComponent(id), {
        method: "DELETE",
      });
      if (res.ok) {
        if (redirectTo) router.push(redirectTo);
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(
        body?.error?.message ??
          "삭제할 수 없습니다. 잠시 후 다시 시도해주세요",
      );
    } catch {
      setError("연결을 확인한 뒤 다시 시도해주세요");
    }
    setPending(false);
    setArmed(false);
    queueMicrotask(() => trigger.current?.focus());
  }
  return (
    <div className={compact ? "delete-campaign is-compact" : "delete-campaign"}>
      {armed ? (
        <div role="alertdialog" aria-label="캠페인 삭제 확인" className="delete-campaign-confirm">
          <p>
            {title ? `“${title}” 캠페인을 ` : "이 캠페인을 "}삭제할까요? 삭제하면
            되돌릴 수 없습니다
          </p>
          <div className="inline">
            <button
              type="button"
              className="button danger small"
              disabled={pending}
              autoFocus
              onClick={() => void remove()}
            >
              {pending ? "삭제 중…" : "삭제 확인"}
            </button>
            <button
              type="button"
              className="button outline small"
              disabled={pending}
              onClick={() => {
                setArmed(false);
                queueMicrotask(() => trigger.current?.focus());
              }}
            >
              취소
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={trigger}
          type="button"
          className="button ghost small"
          onClick={() => {
            setError("");
            setArmed(true);
          }}
        >
          캠페인 삭제
        </button>
      )}
      {error && (
        <p role="alert" className="delete-campaign-error">
          {error}
        </p>
      )}
    </div>
  );
}
