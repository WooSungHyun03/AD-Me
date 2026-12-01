"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

// Two-step confirmation in the page itself; campaigns with proposals are kept by the database.
export function DeleteCampaign({ id }: { id: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/campaigns?id=" + id, { method: "DELETE" });
      if (res.ok) {
        router.push("/dashboard#workspace-campaigns");
        router.refresh();
        return;
      }
      setError(
        "삭제할 수 없습니다. 지원이나 제안이 있는 캠페인은 모집 마감을 이용해주세요",
      );
    } catch {
      setError("연결을 확인한 뒤 다시 시도해주세요");
    }
    setPending(false);
    setArmed(false);
  }
  return (
    <div className="delete-campaign">
      {armed ? (
        <>
          <p>삭제한 캠페인은 되돌릴 수 없습니다</p>
          <button
            type="button"
            className="button primary small"
            disabled={pending}
            onClick={() => void remove()}
          >
            {pending ? "삭제 중…" : "삭제 확인"}
          </button>{" "}
          <button
            type="button"
            className="button outline small"
            disabled={pending}
            onClick={() => setArmed(false)}
          >
            취소
          </button>
        </>
      ) : (
        <button
          type="button"
          className="button ghost small"
          onClick={() => setArmed(true)}
        >
          캠페인 삭제
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
