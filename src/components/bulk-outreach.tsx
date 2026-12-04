"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { KIND_LABEL, MAX_RECIPIENTS, OutreachComposer, type Recipient } from "./outreach-composer";
import { readSendHistory, type SendRecord } from "@/lib/outreach-history";
import "./bulk-outreach.css";

type Sources = { creators: { kind: "creator"; id: string; name: string }[]; interests: { kind: "brand" | "collab"; id: string; name: string }[]; interestsReady: boolean };
type Filter = "all" | "creator" | "brand-collab";

/**
 * Bulk send to what the account saved: saved influencers and saved advertisers / collaboration posts, in one list.
 * Pick any of them, let the AI write the first draft, edit it, and send. Same screen for every account.
 */
export function BulkOutreach({ userId }: { userId: string }) {
  const [sources, setSources] = useState<Sources | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [history, setHistory] = useState<SendRecord[]>([]);
  useEffect(() => {
    const load = () => setHistory(readSendHistory(userId));
    load();
    window.addEventListener("adme-outreach-history", load);
    return () => window.removeEventListener("adme-outreach-history", load);
  }, [userId]);

  useEffect(() => {
    let live = true;
    void fetch("/api/outreach/sources", { cache: "no-store" }).then(async (r) => r.ok && live && setSources(await r.json())).catch(() => {});
    return () => { live = false; };
  }, []);

  const all = useMemo<Recipient[]>(() => [
    ...(sources?.creators ?? []).map((c) => ({ key: `creator:${c.id}`, kind: "creator" as const, id: c.id, name: c.name })),
    ...(sources?.interests ?? []).map((i) => ({ key: `${i.kind}:${i.id}`, kind: i.kind, id: i.id, name: i.name })),
  ], [sources]);
  const list = all.filter((r) => filter === "all" || (filter === "creator" ? r.kind === "creator" : r.kind !== "creator"));
  const chosen = all.filter((r) => selected.has(r.key));
  const toggle = (key: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(key)) n.delete(key); else if (n.size < MAX_RECIPIENTS) n.add(key); return n; });
  const allSelected = list.length > 0 && list.slice(0, MAX_RECIPIENTS).every((r) => selected.has(r.key));
  const tabs: [Filter, string][] = [["all", "전체"], ["creator", "저장한 인플루언서"], ["brand-collab", "관심 광고사·협업글"]];

  return (
    <div className="bo">
      <section className="bo-main" aria-labelledby="bo-title">
        <p className="figma-eyebrow">BULK OUTREACH</p>
        <h1 id="bo-title">일괄 발송</h1>
        <p>저장하거나 관심 등록한 곳 중에서 보낼 곳을 고르면, AI가 초안을 써 주고 내가 고쳐서 한 번에 보낼 수 있어요. AI 추천 결과에서도 바로 보낼 수 있어요</p>
        <h2 className="bo-step"><b>1</b> 보낼 곳 고르기</h2>
        <div role="tablist" aria-label="보관함" className="bo-tabs">
          {tabs.map(([key, label]) => <button key={key} role="tab" type="button" aria-selected={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
        </div>
        {list.length === 0 ? (
          <p className="bo-empty">{sources && !sources.interestsReady ? "관심 목록 기능을 준비 중이에요. " : ""}아직 담아 둔 곳이 없어요. <Link href="/recommendations">AI 추천</Link>이나 <Link href="/creators">탐색</Link>에서 담아 보세요</p>
        ) : (
          <>
            <label className="bo-all"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(list.slice(0, MAX_RECIPIENTS).map((r) => r.key)))} /> 전체 선택 <span>({chosen.length}/{MAX_RECIPIENTS}곳 선택)</span></label>
            <ul className="bo-list">
              {list.map((r) => (
                <li key={r.key}>
                  <label>
                    <input type="checkbox" checked={selected.has(r.key)} disabled={!selected.has(r.key) && selected.size >= MAX_RECIPIENTS} onChange={() => toggle(r.key)} />
                    <span className="bo-name">{r.name}</span>
                    <span className="bo-badge">{KIND_LABEL[r.kind]}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <OutreachComposer recipients={chosen} autoDraft onRemove={(key) => toggle(key)} />
        {history.length > 0 && (
          <section aria-label="최근 발송 기록">
            <h2 className="bo-step">최근 발송 기록</h2>
            <ul className="bo-results">
              {history.map((h) => (
                <li key={h.at} data-ok={h.failed === 0}>
                  {new Date(h.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {h.sent}곳 발송{h.failed ? `, ${h.failed}곳 실패` : ""} · {h.names.join(", ")} · “{h.preview}”
                </li>
              ))}
            </ul>
            <p className="bo-empty">이 기기의 브라우저에만 최근 20건이 저장돼요</p>
          </section>
        )}
      </section>
    </div>
  );
}
