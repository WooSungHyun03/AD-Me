"use client";
import { addSendRecord } from "@/lib/outreach-history";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import "./bulk-outreach.css";

export type TargetKind = "creator" | "brand" | "campaign" | "collab";
export type Recipient = { key: string; kind: TargetKind; id: string; name: string; note?: string; blocked?: string };
type Campaign = { id: string; title: string; product: string; category: string; goal: string };
type Result = { kind: string; id: string; name: string; ok: boolean; message: string };

export const KIND_LABEL: Record<TargetKind, string> = { creator: "인플루언서", brand: "광고사", campaign: "캠페인 공고", collab: "협업 공고" };
export const MAX_RECIPIENTS = 20;
const DRAFT_TARGET: Record<TargetKind, "광고사" | "인플루언서" | "협업 공고" | "캠페인"> = { creator: "인플루언서", brand: "광고사", campaign: "캠페인", collab: "협업 공고" };

/**
 * Write-and-send panel shared by the AI recommendation pages and the saved-list page: the AI writes a first draft
 * from the user's YouTube channel or ad product, the user edits it freely, and one click sends it to every chosen
 * recipient. It works the same for every account; there is no separate advertiser or creator flow.
 */
export function OutreachComposer({ recipients, defaultChannelUrl = "", autoDraft = false, onRemove }: { recipients: Recipient[]; defaultChannelUrl?: string; autoDraft?: boolean; onRemove?: (key: string) => void }) {
  const [source, setSource] = useState<"channel" | "product">("channel");
  const [channelUrl, setChannelUrl] = useState(defaultChannelUrl);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignId, setCampaignId] = useState("");
  const [productName, setProductName] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<{ busy: boolean; note: string }>({ busy: false, note: "" });
  const [send, setSend] = useState<{ busy: boolean; note: string; results: Result[] }>({ busy: false, note: "", results: [] });
  const alive = useRef(true);
  const autoTried = useRef(false);
  const edited = useRef(false);

  useEffect(() => {
    alive.current = true;
    queueMicrotask(() => {
      if (!alive.current) return;
      try { const saved = sessionStorage.getItem("adme:channel"); if (saved) setChannelUrl((cur) => cur || saved); } catch { /* optional */ }
    });
    // Accounts that run campaigns can base the draft on one of them; everyone else types the product name.
    void fetch("/api/bulk-messages", { cache: "no-store" }).then(async (r) => r.ok && alive.current && setCampaigns((await r.json()).campaigns ?? [])).catch(() => {});
    return () => { alive.current = false; };
  }, []);
  useEffect(() => { if (defaultChannelUrl) queueMicrotask(() => setChannelUrl((cur) => cur || defaultChannelUrl)); }, [defaultChannelUrl]);

  const usable = recipients.filter((r) => !r.blocked);
  const kinds = new Set(usable.map((r) => r.kind));
  const target = kinds.size === 1 ? DRAFT_TARGET[[...kinds][0]] : "협업 공고";
  const camp = campaigns.find((c) => c.id === campaignId);
  const canDraft = source === "channel" ? channelUrl.trim().length >= 3 : Boolean(camp?.product || productName.trim());

  const writeDraft = useCallback(async () => {
    setDraft({ busy: true, note: "AI가 초안을 쓰는 중이에요. 보통 10~40초 걸려요" });
    const payload = source === "channel"
      ? { source: "channel", url: channelUrl, target }
      : { source: "product", product: camp?.product || productName, description: camp ? `${camp.title}. 목표: ${camp.goal}` : "", category: camp?.category ?? "", target };
    try {
      const r = await fetch("/api/intelligence/message-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => null);
      if (!r.ok) return setDraft({ busy: false, note: d?.error?.message ?? "초안을 만들지 못했어요. 직접 써도 돼요" });
      if (source === "channel") try { sessionStorage.setItem("adme:channel", channelUrl); } catch { /* optional */ }
      if (!d.runId) {
        setMessage(d.fallback);
        return setDraft({ busy: false, note: "AI 연결이 준비되지 않아 기본 문안으로 채웠어요. 자유롭게 고쳐 쓰세요" });
      }
      const started = Date.now();
      while (alive.current && Date.now() - started < 4 * 60_000) {
        await new Promise((res) => setTimeout(res, 3000));
        const p = await fetch(`/api/intelligence/message-draft?id=${d.runId}`, { cache: "no-store" });
        const s = await p.json().catch(() => null);
        if (p.ok && s?.status === "done" && s.draft) { setMessage(s.draft); return setDraft({ busy: false, note: "AI가 초안을 썼어요. 보내기 전에 읽고 마음대로 고쳐 주세요" }); }
        if (!p.ok || s?.status === "failed") break;
      }
      setMessage(d.fallback);
      setDraft({ busy: false, note: "AI 작성이 끝나지 않아 기본 문안으로 채웠어요. 다시 시도할 수도 있어요" });
    } catch {
      setDraft({ busy: false, note: "네트워크 오류로 초안을 만들지 못했어요" });
    }
  }, [source, channelUrl, target, camp, productName]);

  // First time something is chosen, an AI draft starts by itself when the channel is known.
  useEffect(() => {
    if (!autoDraft || autoTried.current || usable.length === 0 || edited.current || message || source !== "channel" || channelUrl.trim().length < 3) return;
    autoTried.current = true;
    queueMicrotask(() => void writeDraft());
  }, [autoDraft, usable.length, message, source, channelUrl, writeDraft]);

  async function submit() {
    if (send.busy || !usable.length || message.trim().length < 5) return;
    setSend({ busy: true, note: "", results: [] });
    try {
      const r = await fetch("/api/outreach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: message.trim(), targets: usable.map((c) => ({ kind: c.kind, id: c.id, name: c.name.slice(0, 120) })) }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) return setSend({ busy: false, note: d?.error?.message ?? "발송하지 못했어요", results: [] });
      setSend({ busy: false, note: `${d.sent}곳에 보냈고 ${d.failed}곳은 보내지 못했어요`, results: d.results });
      addSendRecord(String(d.owner), { at: new Date().toISOString(), sent: d.sent, failed: d.failed, names: usable.map((c) => c.name).slice(0, 5), preview: message.trim().slice(0, 80) });
    } catch {
      setSend({ busy: false, note: "네트워크 오류로 발송하지 못했어요", results: [] });
    }
  }

  return (
    <section className="bo-composer" aria-label="선택한 곳에 일괄 발송">
      <h2 className="bo-step"><b>{usable.length}</b> 곳에 일괄 발송</h2>
      {recipients.length === 0 ? <p className="bo-empty">위 목록에서 보낼 곳을 체크하면 AI가 초안을 써 드려요</p> : (
        <ul className="bo-chosen">
          {recipients.map((r) => (
            <li key={r.key}><span className="bo-badge">{KIND_LABEL[r.kind]}</span> {r.name}{r.blocked && <small className="bo-warn"> {r.blocked}</small>}{onRemove && <button type="button" onClick={() => onRemove(r.key)} aria-label={`${r.name} 빼기`}>×</button>}</li>
          ))}
        </ul>
      )}
      <div className="bo-draft">
        <div role="radiogroup" aria-label="초안을 쓸 기준" className="bo-tabs">
          <button type="button" role="radio" aria-checked={source === "channel"} onClick={() => setSource("channel")}>내 유튜브 채널로</button>
          <button type="button" role="radio" aria-checked={source === "product"} onClick={() => setSource("product")}>광고 상품으로</button>
        </div>
        {source === "channel" ? (
          <label>내 YouTube 채널 주소<input value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)} placeholder="https://www.youtube.com/@내채널" maxLength={240} /></label>
        ) : (
          <>
            {campaigns.length > 0 && (
              <label>연결할 캠페인
                <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                  <option value="">직접 입력</option>
                  {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.product}</option>)}
                </select>
              </label>
            )}
            {!campaignId && <label>광고 상품 이름<input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="예: 비건 토너" maxLength={120} /></label>}
          </>
        )}
        <button type="button" className="button outline" onClick={writeDraft} disabled={draft.busy || !canDraft}>{draft.busy ? "AI가 쓰는 중…" : message ? "AI 초안 다시 쓰기" : "AI 초안 쓰기"}</button>
      </div>
      {draft.note && <p className="bo-hint" role="status">{draft.note}</p>}
      <label htmlFor="bo-message" className="bo-label">메시지 <small>직접 고칠 수 있어요 · {"{이름}"}은 받는 곳 이름으로 바뀌어요</small></label>
      <textarea id="bo-message" value={message} maxLength={2000} rows={7} onChange={(e) => { edited.current = true; setMessage(e.target.value); }} placeholder="AI 초안이 여기에 나와요. 직접 써도 돼요" />
      <button className="button primary" type="button" disabled={send.busy || !usable.length || message.trim().length < 5} onClick={submit}>{send.busy ? "보내는 중…" : `${usable.length}곳에 일괄 발송`}</button>
      <p className="bo-hint">캠페인 공고는 지원서, 그 밖에는 채팅으로 전달돼요. 차단·연락 불가 대상은 건너뛰고, 한 번에 최대 {MAX_RECIPIENTS}곳까지 보낼 수 있어요</p>
      {send.note && <p role="status" className="bo-note">{send.note} {/필요|부족/.test(send.note) && <Link href="/pricing#bulk_apply">요금제 보기</Link>}</p>}
      {send.results.length > 0 && <ul className="bo-results">{send.results.map((r) => <li key={r.kind + r.id} data-ok={r.ok}><b>{r.ok ? "✓" : "✕"}</b> {r.name} · {r.message}</li>)}</ul>}
    </section>
  );
}
