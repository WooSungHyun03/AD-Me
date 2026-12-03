"use client";

import Link from "next/link";
import { useState } from "react";
import "./campaign-matcher.css";

type Kind = "collabs" | "brands";
type Item = {
  id: string;
  score: number;
  reasons: string[];
  item: { id: string; title?: string; description?: string; categories?: string[]; format?: string; recruitUntil?: string; name?: string; industry?: string; introduction?: string; campaignCount?: number };
};
type Data = { channel: { title: string; subscribers: number | null; topics: string[] }; collabs: Item[]; brands: Item[] };

const copy = {
  collabs: { eyebrow: "COLLAB MATCH", title: "채널 주소로 잘 맞는 협업공고 찾기", empty: "지금 모집 중인 협업공고 중 잘 맞는 곳을 찾지 못했어요", href: (id: string) => `/collabs/${id}` },
  brands: { eyebrow: "BRAND MATCH", title: "채널 주소로 잘 맞는 광고주 찾기", empty: "잘 맞는 광고주를 찾지 못했어요. 채널 소개를 보강해보세요", href: (id: string) => `/brands/${id}` },
} as const;

export function CreatorMatchList({ kind, signedIn, isCreator }: { kind: Kind; signedIn: boolean; isCreator: boolean }) {
  const [url, setUrl] = useState(() => {
    try { return sessionStorage.getItem("adme:channel") ?? ""; } catch { return ""; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const text = copy[kind];

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/intelligence/creator-matches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const json = await response.json().catch(() => null);
      if (!response.ok) return setError(json?.error?.message ?? "추천을 불러오지 못했어요. 잠시 후 다시 시도해주세요");
      try { sessionStorage.setItem("adme:channel", url); } catch { /* optional */ }
      setData(json as Data);
    } catch {
      setError("네트워크 오류로 추천을 불러오지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  const rows = data ? data[kind] : [];
  return (
    <section className="cm-shell" aria-labelledby={`cml-${kind}`}>
      <p className="figma-eyebrow">{text.eyebrow}</p>
      <h3 id={`cml-${kind}`} className="cm-sub">{text.title}</h3>
      {!signedIn ? (
        <p><Link href="/login?next=/recommendations?mode=creator">로그인</Link>하면 내 채널에 맞춰 추천받을 수 있어요</p>
      ) : !isCreator ? (
        <p>인플루언서 계정에서 사용할 수 있어요</p>
      ) : (
        <form onSubmit={run} className="cm-form"><div className="cm-row">
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/@내채널" aria-label="내 YouTube 채널 주소" required minLength={3} maxLength={240} />
          <button className="button primary" type="submit" disabled={busy}>{busy ? "찾는 중…" : "추천 받기"}</button></div>
        </form>
      )}
      {error && <p role="alert" className="cm-bad">{error}</p>}
      {data && (rows.length === 0 ? <p>{text.empty}</p> : (
        <ul className="cm-list" style={{ marginTop: 20 }}>
          {rows.map((m) => (
            <li key={m.id}>
              <div className="cm-body">
                <div className="cm-meta">{kind === "collabs" ? `${(m.item.categories ?? []).join("·")} · ${m.item.format ?? ""} · ~${m.item.recruitUntil ?? ""}` : `${m.item.industry}${m.item.campaignCount ? ` · 모집 중 캠페인 ${m.item.campaignCount}개` : ""}`}</div>
                <strong>{kind === "collabs" ? m.item.title : m.item.name}</strong>
                <ul className="cm-reasons">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
              <div className="cm-score" aria-label={`적합도 ${m.score}점`}>
                <b>{m.score}</b><small>적합도</small>
                <Link href={text.href(m.item.id)} target="_blank" rel="noopener">상세 보기</Link>
              </div>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
