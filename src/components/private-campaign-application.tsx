"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";

export function PrivateCampaignApplication({
  campaignId,
  initial,
}: {
  campaignId: string;
  initial: { pitch: string; status: string } | null;
}) {
  const router = useRouter();
  const pitchId = useId();
  const [pitch, setPitch] = useState(initial?.pitch ?? "");
  const [status, setStatus] = useState(initial?.status ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function save(next: "submitted" | "cancelled") {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/private-activity/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, pitch, status: next }),
      });
      if (!res.ok)
        throw Error(
          "지원 내용을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.",
        );
      setStatus(next);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 시도해주세요.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        void save("submitted");
      }}
    >
      <h2>시연 지원</h2>
      <div className="field">
        <label htmlFor={pitchId}>지원 메시지</label>
        <textarea
          id={pitchId}
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          minLength={10}
          maxLength={2000}
          rows={6}
          required
          disabled={pending}
        />
      </div>
      {status === "submitted" ? (
        <>
          <p role="status">지원 완료 · 제출한 지원 내용이 저장되었습니다.</p>
          <button
            className="button outline"
            type="button"
            disabled={pending}
            onClick={() => void save("cancelled")}
          >
            지원 취소
          </button>
        </>
      ) : (
        <>
          <p>
            {status === "cancelled"
              ? "지원을 취소했습니다. 다시 지원할 수 있습니다."
              : "콘텐츠 기획과 협업 제안을 작성해주세요."}
          </p>
          <button className="button primary" disabled={pending}>
            {pending ? "저장 중…" : "지원서 제출"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
