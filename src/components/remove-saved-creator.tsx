"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function RemoveSavedCreator({
  listId,
  refId,
}: {
  listId: string;
  refId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div>
      <button
        className="button outline small"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/lists/items", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ listId, creatorId: refId }),
            });
            const result = await response.json();
            if (
              !response.ok &&
              !(
                response.status === 404 &&
                result.error?.message === "삭제할 항목이 없습니다."
              )
            )
              throw Error("저장을 해제하지 못했습니다. 다시 시도해주세요.");
            router.refresh();
          } catch (e) {
            setError(e instanceof Error ? e.message : "연결을 확인해주세요.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "해제 중…" : "저장 해제"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
