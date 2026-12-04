"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { MatchConditions } from "@/lib/match-conditions";
import { saveAiPicks } from "@/lib/ai-picks-store";
import { PickBox } from "@/components/outreach-selection";
import { AiWait } from "./ai-wait";
import "./campaign-matcher.css";

type Match = {
  id: string;
  score: number;
  reasons: string[];
  aiReason?: string;
  campaign: { id: string; title: string; product: string; category: string; format: string; budget: number; brand: string; deadline: string | null };
};
type Analysis = {
  channel: { title: string; avatar: string | null; subscribers: number | null; topics: string[]; url: string };
  scanned: number;
  fitted?: number;
  relaxedNote?: string | null;
  ai: "queued" | "unavailable";
  runId: string | null;
  aiOrder: string[];
  matches: Match[];
};
type AiState = "idle" | "running" | "done" | "failed";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const dday = (iso: string | null) => {
  if (!iso) return "상시 모집";
  const days = Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);
  return days > 0 ? `D-${days}` : "마감";
};
const people = (n: number | null) => (n === null ? "비공개" : n >= 10_000 ? `${(n / 10_000).toFixed(n >= 100_000 ? 0 : 1)}만 명` : `${n.toLocaleString("ko-KR")}명`);

export function CampaignMatcher({ url, conditions, runKey }: { url: string; conditions: MatchConditions; runKey: number }) {
  const id = useId();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState<"" | "match">("");
  const [error, setError] = useState<{ text: string; pricing?: string } | null>(null);
  const [aiState, setAiState] = useState<AiState>("idle");
  const alertRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!analysis?.runId || aiState !== "running") return;
    const runId = analysis.runId;
    let stopped = false;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      try {
        const response = await fetch(`/api/intelligence/campaign-match?id=${runId}`, { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (stopped) return;
        if (response.ok && data?.status === "done" && data.output) {
          const picks = new Map<string, { score: number; reason: string }>();
          for (const pick of data.output.matches as { n: number; score: number; reason: string }[]) {
            const cid = analysis.aiOrder[pick.n - 1];
            if (cid) picks.set(cid, { score: pick.score, reason: pick.reason });
          }
          setAnalysis((current) => {
            if (!current) return current;
            const merged = current.matches.map((m) => {
              const pick = picks.get(m.id);
              return pick ? { ...m, score: pick.score, aiReason: pick.reason } : m;
            });
            const picked = merged.filter((m) => m.aiReason).sort((a, b) => b.score - a.score);
            return { ...current, matches: picked };
          });
          saveAiPicks(
            "campaigns",
            [...picks.keys()].flatMap((cid) => {
              const m = analysis.matches.find((x) => x.id === cid);
              return m ? [{ id: cid, name: `${m.campaign.brand} · ${m.campaign.title}`, note: m.campaign.product }] : [];
            }),
          );
          setAiState("done");
          return;
        }
        if (response.ok && data?.status === "failed") return setAiState("failed");
      } catch {
        /* keep polling */
      }
      if (Date.now() - started > 8 * 60_000) return setAiState("failed");
      timer = setTimeout(tick, 4000);
    };
    let timer = setTimeout(tick, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [analysis?.runId, aiState]); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (text: string, pricing?: string) => {
    setError({ text, pricing });
    queueMicrotask(() => alertRef.current?.focus());
  };

  async function analyze() {
    if (busy) return;
    setBusy("match");
    setError(null);
    setAiState("idle");
    try {
      const response = await fetch("/api/intelligence/campaign-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, conditions }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        fail(data?.error?.message ?? "캠페인을 찾지 못했어요. 잠시 후 다시 시도해주세요", response.status === 402 ? "campaign_match" : undefined);
        return;
      }
      const next = data as Analysis;
      setAnalysis(next);
      setAiState(next.ai === "queued" && next.runId ? "running" : "failed");
    } catch {
      fail("네트워크 오류로 캠페인을 찾지 못했어요");
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    if (runKey > 0) queueMicrotask(() => void analyze());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  return (
    <section className="cm-shell" aria-labelledby={`${id}-t`}>
      <div className="cm-head"><h2 id={`${id}-t`} className="cm-sub">AI 추천 캠페인 공고</h2><p>조건에 맞는 모집 중 캠페인 가운데 내 채널과 잘 맞는 곳을 AI가 골랐어요. 마음에 드는 곳을 체크하면 아래에서 AI 초안으로 한 번에 보낼 수 있어요</p></div>
      {error && (
        <p className="cm-error" role="alert" tabIndex={-1} ref={alertRef}>
          {error.text} {error.pricing && <Link href={`/pricing#${error.pricing}`}>요금제 보기</Link>}
        </p>
      )}
      {busy === "match" && <AiWait phase="lookup" label="AI가 내 채널에 맞는 캠페인을 고르는 중" />}
      {analysis?.relaxedNote && <p className="cm-note" role="status">{analysis.relaxedNote}</p>}
      {analysis && aiState === "running" && <AiWait phase="analyze" count={analysis.aiOrder.length} label="AI가 내 채널에 맞는 캠페인을 고르는 중" />}
      {analysis && aiState === "failed" && <p role="alert" className="cm-error">AI 분석을 끝내지 못했어요. 잠시 후 다시 시도해주세요 (사용 횟수는 다시 차감되지 않아요)</p>}
      {analysis && aiState === "done" && (
        <div className="cm-results aiw-pop" aria-live="polite">
          <div className="cm-channel">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {analysis.channel.avatar && <img src={analysis.channel.avatar} alt="" width={44} height={44} />}
            <div>
              <strong>{analysis.channel.title}</strong>
              <span>구독자 {people(analysis.channel.subscribers)}{analysis.channel.topics.length ? ` · ${analysis.channel.topics.join(", ")}` : ""}</span>
            </div>
            <span className="cm-scanned">모집 중 {analysis.scanned}개 중 AI가 {analysis.matches.length}개 선택</span>
          </div>
          {analysis.matches.length === 0 ? (
            <p>지금 모집 중인 캠페인 중 잘 맞는 곳을 찾지 못했어요. 채널 소개를 보강하거나 나중에 다시 시도해보세요</p>
          ) : (
            <>
              <ul className="cm-list">
                {analysis.matches.map((m) => {
                  return (
                    <li key={m.id} className="cm-nopick">

                      <div className="cm-body">
                        <PickBox recipient={{ key: `campaign:${m.id}`, kind: "campaign", id: m.id, name: `${m.campaign.brand} · ${m.campaign.title}`.slice(0, 120) }} />
                        <div className="cm-meta">{m.campaign.brand} · {m.campaign.category} · {m.campaign.format}</div>
                        <strong>{m.campaign.title}</strong>
                        <div className="cm-meta">{m.campaign.product} · 예산 {won(m.campaign.budget)} · {dday(m.campaign.deadline)}</div>
                        {m.aiReason && <p className="cm-aireason"><b>AI 추천</b> {m.aiReason}</p>}
                      </div>
                      <div className="cm-score" aria-label={`적합도 ${m.score}점`}>
                        <b>{m.score}</b><small>적합도</small>
                        <Link href={`/jobs/${m.id}`} target="_blank" rel="noopener">상세 보기</Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
