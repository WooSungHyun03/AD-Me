"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";

export function PrivateCampaignApplication({
  campaignId,
  initial,
  channel,
  files = [],
}: {
  campaignId: string;
  initial: { pitch: string; status: string; channel_snapshot?: { name?: string; subscribers?: number; url?: string } | null } | null;
  files?: { id: string; name: string; mime: string; url: string }[];
  channel: { channel_name: string; subscribers?: number; url: string } | null;
}) {
  const router = useRouter();
  const pitchId = useId();
  const [pitch, setPitch] = useState(initial?.pitch ?? "");
  const [status, setStatus] = useState(initial?.status ?? "");
  const [pending, setPending] = useState(false);
  const [attachments, setAttachments] = useState<{ id: string; name: string; mime: string }[]>([]);
  const [error, setError] = useState("");
  const channelSnapshot = initial?.channel_snapshot;
  const sentChannel = channelSnapshot?.name ? { channel_name: channelSnapshot.name, subscribers: channelSnapshot.subscribers, url: channelSnapshot.url } : null;
  const displayedChannel = sentChannel ?? channel;
  async function save(next: "submitted" | "cancelled") {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/private-activity/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, pitch, status: next, attachmentIds: attachments.map((f) => f.id) }),
      });
      if (!res.ok)
        throw Error(
          "지원 내용을 저장하지 못했습니다. 잠시 후 다시 시도해주세요",
        );
      setStatus(next);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 시도해주세요");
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
      <h2>캠페인 지원</h2>
      {displayedChannel ? <article className="application-channel-preview"><p className="figma-eyebrow">지원에 포함되는 채널</p><strong>{displayedChannel.channel_name}</strong><p>{typeof displayedChannel.subscribers === "number" ? `${displayedChannel.subscribers.toLocaleString("ko-KR")}명 구독자` : "구독자 수 정보 없음"}</p><a href={displayedChannel.url} target="_blank" rel="noreferrer">YouTube 채널 열기</a></article> : <p role="alert">먼저 YouTube 채널을 등록하고 소유권을 확인해주세요 <a href="/settings/youtube">채널 등록 및 인증</a></p>}
      {status === "submitted" && files.length > 0 && <ul className="application-file-list">{files.map((file) => <li key={file.id}>{file.mime.startsWith("image/") && <img src={file.url} alt={file.name} />}<a href={file.url}>{file.name}{file.mime.startsWith("image/") ? " · 이미지 열기" : " · 다운로드"}</a></li>)}</ul>}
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
          disabled={pending || (!channel && status !== "submitted")}
        />
      </div>
      {status !== "submitted" && <label className="field">파일 첨부<input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" disabled={pending || attachments.length >= 5} onChange={async (e) => { const selected = Array.from(e.target.files ?? []).slice(0, 5-attachments.length); for (const file of selected) { const form = new FormData(); form.set("campaignId", campaignId); form.set("file", file); const response = await fetch("/api/application-files", { method: "POST", body: form }); const data = await response.json(); if (!response.ok) { setError(data.error?.message ?? "파일을 올리지 못했습니다"); break; } setAttachments((current) => [...current, data]); } e.target.value = ""; }} />{attachments.map((file) => <span key={file.id} className="application-file-chip">{file.name}<button type="button" onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))} aria-label={`${file.name} 삭제`}>×</button></span>)}<small>이미지 또는 PDF, 파일당 5MB 이하, 최대 5개</small></label>}
      {status === "submitted" ? (
        <>
          <p role="status">지원 완료 · 제출한 지원 내용이 저장되었습니다</p>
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
              ? "지원을 취소했습니다. 다시 지원할 수 있습니다"
              : "콘텐츠 기획과 협업 제안을 작성해주세요"}
          </p>
          <button className="button primary" disabled={pending || !channel}>
            {pending ? "저장 중…" : "지원서 제출"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
