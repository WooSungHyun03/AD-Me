"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadAiPicks, type PickKind } from "@/lib/ai-picks-store";
import "./bulk-outreach.css";

type Role = "brand" | "creator";
type TargetKind = "creator" | "brand" | "campaign" | "collab";
type Recipient = { key: string; kind: TargetKind; id: string; name: string; note?: string; blocked?: string };
type Sources = { creators: { kind: "creator"; id: string; name: string }[]; interests: { kind: "brand" | "collab"; id: string; name: string }[]; interestsReady: boolean };
type Campaign = { id: string; title: string; product: string; category: string; goal: string };
type History = { id: string; body: string; createdAt: string; delivered: number; skipped: number };
type Result = { kind: string; id: string; name: string; ok: boolean; message: string };

const KIND_LABEL: Record<TargetKind, string> = { creator: "인플루언서", brand: "광고사", campaign: "캠페인 공고", collab: "협업 공고" };
const MAX = { brand: 50, creator: 20 } as const;

type TabKey = "ai-ad" | "ai-creator" | "saved-ad" | "saved-creator";
const TABS: Record<Role, { key: TabKey; label: string; hint: string; target: string }[]> = {
  brand: [
    { key: "ai-creator", label: "AI 추천 인플루언서", hint: "AI 크리에이터 탐색에서 나온 마지막 추천 결과예요", target: "인플루언서" },
    { key: "saved-creator", label: "관심 등록 인플루언서", hint: "저장·후보에 담아 둔 크리에이터예요", target: "인플루언서" },
  ],
  creator: [
    { key: "ai-ad", label: "AI 추천 광고사·캠페인", hint: "AI 추천 결과(광고사, 캠페인 공고)예요", target: "광고사" },
    { key: "ai-creator", label: "AI 추천 인플루언서·협업", hint: "AI 추천 결과(인플루언서, 협업 공고)예요", target: "인플루언서" },
    { key: "saved-ad", label: "관심 광고사·협업글", hint: "광고사·협업 공고 상세에서 ‘관심 등록’한 곳이에요", target: "광고사" },
    { key: "saved-creator", label: "관심 인플루언서", hint: "저장·후보에 담아 둔 크리에이터예요", target: "인플루언서" },
  ],
};

function aiRecipients(kinds: [PickKind, TargetKind][]): Recipient[] {
  return kinds.flatMap(([pick, kind]) =>
    (loadAiPicks(pick)?.items ?? []).map((item) => ({
      key: `${kind}:${item.id}`, kind, id: item.id, name: item.name, note: item.note,
      blocked: kind === "creator" && item.note === "YouTube 채널" ? "등록 전 채널이라 메시지를 보낼 수 없어요" : undefined,
    })),
  );
}

export function BulkOutreach({ role }: { role: Role }) {
  const tabs = TABS[role];
  const [tab, setTab] = useState<TabKey>(tabs[0].key);
  const [sources, setSources] = useState<Sources | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [ai, setAi] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [channelUrl, setChannelUrl] = useState("");
  const [productName, setProductName] = useState("");
  const [draft, setDraft] = useState<{ state: "idle" | "busy"; note: string }>({ state: "idle", note: "" });
  const [send, setSend] = useState<{ busy: boolean; note: string; results: Result[] }>({ busy: false, note: "", results: [] });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    // Browser-only values (last AI lists, remembered channel) are read after hydration, outside the render pass.
    queueMicrotask(() => {
      if (!alive.current) return;
      try { setChannelUrl(sessionStorage.getItem("adme:channel") ?? ""); } catch { /* optional */ }
      setAi(aiRecipients([["influencers", "creator"], ["brands", "brand"], ["campaigns", "campaign"], ["collabs", "collab"]]));
    });
    void fetch("/api/outreach/sources", { cache: "no-store" }).then(async (r) => r.ok && alive.current && setSources(await r.json())).catch(() => {});
    if (role === "brand")
      void fetch("/api/bulk-messages", { cache: "no-store" }).then(async (r) => {
        if (!r.ok || !alive.current) return;
        const d = await r.json();
        setCampaigns(d.campaigns ?? []);
        setHistory(d.history ?? []);
      }).catch(() => {});
    return () => { alive.current = false; };
  }, [role]);

  const list = useMemo<Recipient[]>(() => {
    const byKind = (kinds: TargetKind[]) => ai.filter((r) => kinds.includes(r.kind));
    const saved = (kinds: ("creator" | "brand" | "collab")[]): Recipient[] => [
      ...(kinds.includes("creator") ? (sources?.creators ?? []).map((c) => ({ key: `creator:${c.id}`, kind: "creator" as const, id: c.id, name: c.name })) : []),
      ...(sources?.interests ?? []).filter((i) => kinds.includes(i.kind)).map((i) => ({ key: `${i.kind}:${i.id}`, kind: i.kind, id: i.id, name: i.name })),
    ];
    if (tab === "ai-ad") return byKind(["brand", "campaign"]);
    if (tab === "ai-creator") return role === "brand" ? byKind(["creator"]) : byKind(["creator", "collab"]);
    if (tab === "saved-ad") return saved(["brand", "collab"]);
    return saved(["creator"]);
  }, [tab, ai, sources, role]);

  const max = MAX[role];
  const usable = list.filter((r) => !r.blocked);
  const chosen = list.filter((r) => selected.has(r.key));
  const toggle = (key: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(key)) n.delete(key); else if (n.size < max) n.add(key); return n; });
  const allSelected = usable.length > 0 && usable.slice(0, max).every((r) => selected.has(r.key));

  const writeDraft = useCallback(async () => {
    setDraft({ state: "busy", note: "AI가 문안을 쓰는 중이에요. 보통 10~40초 걸려요" });
    const target = tabs.find((t) => t.key === tab)?.target ?? "상대";
    const camp = campaigns.find((c) => c.id === campaignId);
    const payload = role === "creator"
      ? { source: "channel", url: channelUrl, target }
      : { source: "product", product: camp?.product || productName, description: camp ? `${camp.title}. 목표: ${camp.goal}` : "", category: camp?.category ?? "", target };
    try {
      const r = await fetch("/api/intelligence/message-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => null);
      if (!r.ok) return setDraft({ state: "idle", note: d?.error?.message ?? "문안을 만들지 못했어요" });
      if (role === "creator") try { sessionStorage.setItem("adme:channel", channelUrl); } catch { /* optional */ }
      if (!d.runId) {
        setMessage(d.fallback);
        return setDraft({ state: "idle", note: "AI 연결이 준비되지 않아 기본 문안으로 채웠어요. 자유롭게 고쳐 쓰세요" });
      }
      const started = Date.now();
      while (alive.current && Date.now() - started < 4 * 60_000) {
        await new Promise((res) => setTimeout(res, 3000));
        const p = await fetch(`/api/intelligence/message-draft?id=${d.runId}`, { cache: "no-store" });
        const s = await p.json().catch(() => null);
        if (p.ok && s?.status === "done" && s.draft) { setMessage(s.draft); return setDraft({ state: "idle", note: "AI가 작성했어요. 보내기 전에 꼭 읽고 고쳐 주세요" }); }
        if (!p.ok || s?.status === "failed") break;
      }
      setMessage(d.fallback);
      setDraft({ state: "idle", note: "AI 작성이 끝나지 않아 기본 문안으로 채웠어요. 다시 시도할 수도 있어요" });
    } catch {
      setDraft({ state: "idle", note: "네트워크 오류로 문안을 만들지 못했어요" });
    }
  }, [tab, tabs, role, campaigns, campaignId, productName, channelUrl]);

  async function submit() {
    if (send.busy || !chosen.length || message.trim().length < 5) return;
    setSend({ busy: true, note: "", results: [] });
    try {
      if (role === "creator") {
        const r = await fetch("/api/outreach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: message.trim(), targets: chosen.map((c) => ({ kind: c.kind, id: c.id, name: c.name.slice(0, 120) })) }) });
        const d = await r.json().catch(() => null);
        if (!r.ok) return setSend({ busy: false, note: d?.error?.message ?? "발송하지 못했어요", results: [] });
        return setSend({ busy: false, note: `${d.sent}곳에 보냈고 ${d.failed}곳은 보내지 못했어요`, results: d.results });
      }
      const personal = message.includes("{이름}");
      const groups = personal ? chosen.map((c) => [c]) : [chosen];
      let delivered = 0, skipped = 0, error = "";
      for (const group of groups) {
        const body = personal ? message.replaceAll("{이름}", group[0].name) : message;
        const r = await fetch("/api/bulk-messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: crypto.randomUUID(), creatorIds: group.map((g) => g.id), message: body.trim(), campaignId: campaignId || null }) });
        const d = await r.json().catch(() => null);
        if (!r.ok) { error = d?.error?.message ?? "발송하지 못했어요"; break; }
        delivered += d.delivered; skipped += d.skipped;
      }
      setSend({ busy: false, note: error ? `${error} (전달 ${delivered}명)` : `${delivered}명에게 전달했고 ${skipped}명은 건너뛰었어요`, results: [] });
      const h = await fetch("/api/bulk-messages", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (h?.history) setHistory(h.history);
    } catch {
      setSend({ busy: false, note: "네트워크 오류로 발송하지 못했어요", results: [] });
    }
  }

  const current = tabs.find((t) => t.key === tab)!;
  const emptyAi = tab.startsWith("ai") ? <>아직 AI 추천 결과가 없어요. <Link href={role === "brand" ? "/recommendations?mode=advertiser" : "/recommendations?mode=creator"}>AI 추천 받으러 가기</Link></> : null;
  return (
    <div className="bo">
      <section className="bo-main" aria-labelledby="bo-title">
        <p className="figma-eyebrow">BULK OUTREACH</p>
        <h1 id="bo-title">일괄 발송</h1>
        <p>{role === "brand" ? "AI가 추천한 인플루언서나 관심 등록한 인플루언서에게 광고 협업 의사를 채팅으로 한 번에 물어보세요" : "AI가 추천한 광고사·협업글·인플루언서나 관심 등록한 곳에 나를 소개하고 지원하는 글을 한 번에 보내세요"}</p>

        <h2 className="bo-step"><b>1</b> 받는 곳 고르기</h2>
        <div role="tablist" aria-label="받는 곳 묶음" className="bo-tabs">
          {tabs.map((t) => <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setSelected(new Set()); }}>{t.label}</button>)}
        </div>
        <p className="bo-hint">{current.hint}</p>
        {list.length === 0 ? (
          <p className="bo-empty">{emptyAi ?? (tab === "saved-ad" && sources && !sources.interestsReady ? "관심 목록 기능을 준비 중이에요" : "아직 담아 둔 곳이 없어요")}</p>
        ) : (
          <>
            <label className="bo-all"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(usable.slice(0, max).map((r) => r.key)))} /> 전체 선택 <span>({chosen.length}/{max}곳 선택)</span></label>
            <ul className="bo-list">
              {list.map((r) => (
                <li key={r.key}>
                  <label>
                    <input type="checkbox" checked={selected.has(r.key)} disabled={Boolean(r.blocked) || (!selected.has(r.key) && selected.size >= max)} onChange={() => toggle(r.key)} />
                    <span className="bo-name">{r.name}</span>
                    <span className="bo-badge">{KIND_LABEL[r.kind]}</span>
                    {r.note && <small>{r.note}</small>}
                    {r.blocked && <small className="bo-warn">{r.blocked}</small>}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="bo-step"><b>2</b> 메시지 쓰기</h2>
        <div className="bo-draft">
          {role === "creator" ? (
            <label>내 YouTube 채널 주소<input value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)} placeholder="https://www.youtube.com/@내채널" maxLength={240} /></label>
          ) : (
            <>
              <label>연결할 캠페인(광고 상품)
                <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                  <option value="">직접 입력</option>
                  {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.product}</option>)}
                </select>
              </label>
              {!campaignId && <label>광고 상품 이름<input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="예: 비건 토너" maxLength={120} /></label>}
            </>
          )}
          <button type="button" className="button outline" onClick={writeDraft} disabled={draft.state === "busy" || (role === "creator" ? channelUrl.trim().length < 3 : !campaignId && !productName.trim())}>
            {draft.state === "busy" ? "AI가 쓰는 중…" : role === "creator" ? "내 유튜브 채널로 AI 자동 작성" : "광고 상품으로 AI 자동 작성"}
          </button>
        </div>
        {draft.note && <p className="bo-hint" role="status">{draft.note}</p>}
        <label htmlFor="bo-message" className="bo-label">메시지 <small>{"{이름}"}은 받는 곳 이름으로 바뀌어요</small></label>
        <textarea id="bo-message" value={message} maxLength={role === "creator" ? 2000 : 2900} rows={7} onChange={(e) => setMessage(e.target.value)} placeholder={role === "creator" ? "나를 소개하고 지원하는 글을 쓰거나 위의 AI 자동 작성을 눌러보세요" : "함께하고 싶은 협업을 소개하거나 위의 AI 자동 작성을 눌러보세요"} />

        <h2 className="bo-step"><b>3</b> 보내기</h2>
        <div className="bo-summary">
          <strong>{chosen.length}곳 선택</strong>
          <span>{role === "brand" ? `예상 ${chosen.length}건 차감 · 최대 ${(chosen.length * 380).toLocaleString("ko-KR")}원 상당. 차단·중복·연락 불가 대상은 건너뛰어요` : "캠페인 공고에는 지원서로, 광고사·협업글·인플루언서에게는 채팅으로 전달돼요. 한 번에 최대 20곳, 무료 1회 이후에는 일괄 지원권이 필요해요"}</span>
        </div>
        <button className="button primary" type="button" disabled={send.busy || !chosen.length || message.trim().length < 5} onClick={submit}>{send.busy ? "보내는 중…" : `${chosen.length}곳에 일괄 발송`}</button>
        {send.note && <p role="status" className="bo-note">{send.note} {/필요|부족/.test(send.note) && <Link href="/pricing#bulk_apply">요금제 보기</Link>}</p>}
        {send.results.length > 0 && (
          <ul className="bo-results">{send.results.map((r) => <li key={r.kind + r.id} data-ok={r.ok}><b>{r.ok ? "✓" : "✕"}</b> {r.name} · {r.message}</li>)}</ul>
        )}
      </section>
      {role === "brand" && (
        <aside className="bo-history" aria-labelledby="bo-history-title">
          <h2 id="bo-history-title">발송 내역</h2>
          {history.length ? history.map((h) => <article key={h.id}><time>{new Date(h.createdAt).toLocaleString("ko-KR")}</time><p>{h.body}</p><strong>{h.delivered}명 전달</strong> <small>{h.skipped}명 건너뜀</small></article>) : <p className="bo-empty">아직 발송한 메시지가 없어요</p>}
        </aside>
      )}
    </div>
  );
}
