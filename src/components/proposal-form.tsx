"use client";
import { useState } from "react";
import { Button } from "./ui/button";
import { FormField, InlineStatus } from "./ui/form-field";
export function ProposalForm({
  campaignId,
  creators,
  selectedCreatorId,
  channel,
  kind = "proposal",
}: {
  campaignId: string;
  creators: { id: string; name: string }[];
  selectedCreatorId?: string;
  channel?: { channel_name: string; avatar?: string | null; subscribers?: number | null; url: string } | null;
  kind?: "proposal" | "application";
}) {
  const [message, setMessage] = useState(""), [files, setFiles] = useState<{id:string;name:string;mime:string}[]>([]),
    [pending, setPending] = useState(false),
    [ok, setOk] = useState(false), [length, setLength] = useState(0);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setPending(true);
        try {
          const res = await fetch("/api/proposals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              campaignId,
              creatorId: form.get("creatorId"),
              brief: form.get("brief"),
              kind,
              attachmentIds: kind === "application" ? files.map((f) => f.id) : [],
            }),
          });
          const d = await res.json();
          setOk(res.ok);
          setMessage(
            res.ok
              ? "전송되었습니다. 워크스페이스에서 진행 상황을 확인하세요"
              : d.error?.message || "전송 실패",
          );
        } catch {
          setOk(false);
          setMessage("네트워크 연결을 확인해주세요");
        } finally {
          setPending(false);
        }
      }}
    >
      {kind === "application" && (channel ? <article className="application-channel-preview"><p className="figma-eyebrow">이번 지원서와 함께 전달할 채널</p><strong>{channel.channel_name}</strong><p>{typeof channel.subscribers === "number" ? `${channel.subscribers.toLocaleString("ko-KR")}명 구독자` : "구독자 정보 없음"}</p><a href={channel.url} target="_blank" rel="noreferrer">YouTube 채널 열기</a>{channel.avatar && <img src={channel.avatar} alt="" width={48} height={48} />}</article> : <p role="alert">먼저 YouTube 채널을 등록하고 인증해주세요 <a href="/settings/youtube">채널 등록 및 인증</a></p>)}
      <FormField label={kind === "proposal" ? "협업을 제안할 크리에이터" : "지원할 내 프로필"} required>
        {(aria) => (
          <select {...aria} name="creatorId" defaultValue={selectedCreatorId} required>
            {creators.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField
        label={kind === "proposal" ? "협업 제안 메시지" : "지원 메시지"}
        required
        hint={`10자 이상 3,000자 이하 · 현재 ${length.toLocaleString("ko-KR")}자`}
      >
        {(aria) => (
          <textarea
            {...aria}
            name="brief"
            required
            minLength={10}
            maxLength={3000}
            onChange={(e) => setLength(e.target.value.length)}
            placeholder="제품과 협업 일정, 전달하고 싶은 이야기를 작성해주세요"
          />
        )}
      </FormField>
      {kind === "application" && <label className="field">파일 첨부<input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" disabled={pending || files.length >= 5} onChange={async (e) => { const selected = Array.from(e.target.files ?? []).slice(0, 5-files.length); for (const file of selected) { const form = new FormData(); form.set("campaignId", campaignId); form.set("file", file); const response = await fetch("/api/application-files", { method: "POST", body: form }); const data = await response.json(); if (!response.ok) { setOk(false); setMessage(data.error?.message ?? "파일을 올리지 못했습니다"); break; } setFiles((current) => [...current, data]); } e.target.value = ""; }} />{files.map((file) => <span key={file.id} className="application-file-chip">{file.name}<button type="button" onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))} aria-label={`${file.name} 삭제`}>×</button></span>)}<small>이미지 또는 PDF, 파일당 5MB 이하, 최대 5개</small></label>}
      <Button disabled={pending || !creators.length || (kind === "application" && !channel)}>
        {pending
          ? "전송 중…"
          : kind === "proposal"
            ? "협업 제안 전송"
            : "캠페인 지원"}
      </Button>
      {!creators.length && (
        <p className="notice">
          연결된 실제 크리에이터 계정이 없습니다. 가상 프로필에 메시지를
          발송하지 않습니다
        </p>
      )}
      {message && <InlineStatus tone={ok ? "success" : "error"}>{message}</InlineStatus>}
    </form>
  );
}
