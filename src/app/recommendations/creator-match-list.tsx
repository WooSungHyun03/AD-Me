"use client";

import Link from "next/link";
import { useState } from "react";
import { AiWait } from "./ai-wait";
import { useAiPoll } from "./use-ai-poll";
import "./campaign-matcher.css";

type Kind = "collabs" | "brands";
type Candidate = { id: string; title?: string; categories?: string[]; format?: string; recruitUntil?: string; name?: string; industry?: string; introduction?: string; campaignCount?: number };
type Started = { channel: { title: string; subscribers: number | null; topics: string[] }; runId: string | null; candidates: Candidate[] };

const copy = {
  collabs: { label: "AI가 내 채널에 맞는 협업공고를 고르는 중", empty: "지금 모집 중인 협업공고가 없어요", href: (id: string) => `/collabs/${id}` },
  brands: { label: "AI가 내 채널에 맞는 광고주를 고르는 중", empty: "추천할 광고주를 찾지 못했어요", href: (id: string) => `/brands/${id}` },
} as const;

export function CreatorMatchList({ kind, signedIn, isCreator }: { kind: Kind; signedIn: boolean; isCreator: boolean }) {
  const [url, setUrl] = useState(() => {
    try { return sessionStorage.getItem("adme:channel") ?? ""; } catch { return ""; }
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<{ text: string; pricing?: boolean } | null>(null);
  const [started, setStarted] = useState<Started | null>(null);
  const poll = useAiPoll(started?.runId ?? null);
  const text = copy[kind];

  async function run(event: React.FormEvent) {
    event.preventDefault();
    if (starting || poll.status === "running") return;
    setStarting(true);
    setError(null);
    setStarted(null);
    try {
      const response = await fetch("/api/intelligence/creator-matches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, kind }) });
      const json = await response.json().catch(() => null);
      if (!response.ok) return setError({ text: json?.error?.message ?? "추천을 시작하지 못했어요. 잠시 후 다시 시도해주세요", pricing: response.status === 402 });
      try { sessionStorage.setItem("adme:channel", url); } catch { /* optional */ }
      setStarted(json as Started);
    } catch {
      setError({ text: "네트워크 오류로 추천을 시작하지 못했어요" });
    } finally {
      setStarting(false);
    }
  }

  const waiting = starting || (started?.runId && poll.status === "running");
  return (
    <section className="cm-shell" aria-label={text.label}>
      {!signedIn ? (
        <p><Link href="/login">로그인</Link>하면 내 채널에 맞춰 AI 추천을 받을 수 있어요</p>
      ) : !isCreator ? (
        <p>인플루언서 계정에서 사용할 수 있어요</p>
      ) : (
        <form onSubmit={run} className="cm-form">
          <label htmlFor={`url-${kind}`}>내 YouTube 채널 주소</label>
          <div className="cm-row">
            <input id={`url-${kind}`} type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/@내채널" required minLength={3} maxLength={240} />
            <button className="button primary" type="submit" disabled={Boolean(waiting)}>{waiting ? "AI 분석 중…" : "AI 추천 받기"}</button>
          </div>
          <small>AI 맞춤 추천 무료 3회, 이후에는 <Link href="/pricing#campaign_match">AI 맞춤 추천권</Link>이 필요해요. 공개된 채널 정보만 사용하고 저장하지 않아요</small>
        </form>
      )}
      {error && <p role="alert" className="cm-error">{error.text} {error.pricing && <Link href="/pricing#campaign_match">요금제 보기</Link>}</p>}
      {waiting && <AiWait phase={starting ? "lookup" : "analyze"} count={started?.candidates.length} label={text.label} />}
      {started && !started.runId && <p>{text.empty}</p>}
      {started?.runId && poll.status === "failed" && <p role="alert" className="cm-error">AI 분석을 끝내지 못했어요. 잠시 후 다시 시도해주세요 (사용 횟수는 다시 차감되지 않아요)</p>}
      {started && poll.status === "done" && (
        <div className="cm-results aiw-pop" aria-live="polite">
          <div className="cm-channel"><div><strong>{started.channel.title}</strong><span>AI가 후보 {started.candidates.length}개를 읽고 {poll.picks.length}개를 골랐어요</span></div></div>
          <ul className="cm-list cm-two">
            {poll.picks.map((pick) => {
              const c = started.candidates[pick.n - 1];
              if (!c) return null;
              return (
                <li key={c.id}>
                  <div className="cm-body">
                    <div className="cm-meta">{kind === "collabs" ? `${(c.categories ?? []).join("·")} · ${c.format ?? ""} · ~${c.recruitUntil ?? ""}` : `${c.industry ?? ""}${c.campaignCount ? ` · 모집 중 캠페인 ${c.campaignCount}개` : ""}`}</div>
                    <strong>{kind === "collabs" ? c.title : c.name}</strong>
                    <p className="cm-aireason"><b>AI 추천</b> {pick.reason}</p>
                  </div>
                  <div className="cm-score" aria-label={`AI 적합도 ${pick.score}점`}>
                    <b>{pick.score}</b><small>AI 적합도</small>
                    <Link href={text.href(c.id)} target="_blank" rel="noopener">상세 보기</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
