"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  ai: "queued" | "unavailable";
  runId: string | null;
  aiOrder: string[];
  matches: Match[];
};
type AiState = "idle" | "running" | "done" | "failed";
type SendResult = { campaign: string; ok: boolean; message: string };

const MAX_BATCH = 10;
const defaultPitch =
  "안녕하세요, {채널} 채널을 운영하고 있습니다. {브랜드}의 '{캠페인}' 캠페인이 제 채널의 방향과 잘 맞는다고 생각해 지원합니다. {상품}을(를) 솔직한 사용 경험 중심으로 소개하고, 광고 표시와 제작 가이드를 지키겠습니다. 편하게 연락 주세요";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const dday = (iso: string | null) => {
  if (!iso) return "상시 모집";
  const days = Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);
  return days > 0 ? `D-${days}` : "마감";
};
const people = (n: number | null) => (n === null ? "비공개" : n >= 10_000 ? `${(n / 10_000).toFixed(n >= 100_000 ? 0 : 1)}만 명` : `${n.toLocaleString("ko-KR")}명`);

export function CampaignMatcher({ signedIn, isCreator }: { signedIn: boolean; isCreator: boolean }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [pitch, setPitch] = useState(defaultPitch);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"" | "match" | "send">("");
  const [error, setError] = useState<{ text: string; pricing?: string } | null>(null);
  const [results, setResults] = useState<Map<string, SendResult>>(new Map());
  const [aiState, setAiState] = useState<AiState>("idle");
  const alertRef = useRef<HTMLParagraphElement>(null);

  const sentIds = useMemo(() => new Set([...results.values()].filter((r) => r.ok).map((r) => r.campaign)), [results]);
  const pending = [...selected].filter((cid) => !sentIds.has(cid));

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
          setSelected(new Set([...picks.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([cid]) => cid)));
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

  async function analyze(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy("match");
    setError(null);
    setResults(new Map());
    setAiState("idle");
    try {
      const response = await fetch("/api/intelligence/campaign-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        fail(data?.error?.message ?? "캠페인을 찾지 못했어요. 잠시 후 다시 시도해주세요", response.status === 402 ? "campaign_match" : undefined);
        return;
      }
      const next = data as Analysis;
      setAnalysis(next);
      setAiState(next.ai === "queued" && next.runId ? "running" : "failed");
      setSelected(new Set());
    } catch {
      fail("네트워크 오류로 캠페인을 찾지 못했어요");
    } finally {
      setBusy("");
    }
  }

  function toggle(cid: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(cid)) next.delete(cid);
      else if (next.size < MAX_BATCH) next.add(cid);
      return next;
    });
  }

  async function sendAll() {
    if (busy || !analysis || !pending.length) return;
    setBusy("send");
    setError(null);
    const byId = new Map(analysis.matches.map((m) => [m.id, m.campaign]));
    const applications = pending.map((cid) => {
      const c = byId.get(cid)!;
      const text = pitch
        .replaceAll("{채널}", analysis.channel.title)
        .replaceAll("{브랜드}", c.brand)
        .replaceAll("{캠페인}", c.title)
        .replaceAll("{상품}", c.product)
        .slice(0, 2000);
      return { campaign: cid, pitch: text };
    });
    try {
      const response = await fetch("/api/campaign-applications/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applications }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        fail(data?.error?.message ?? "일괄 지원을 보내지 못했어요", response.status === 402 ? "bulk_apply" : undefined);
        return;
      }
      setResults((current) => {
        const next = new Map(current);
        for (const r of (data as { results: SendResult[] }).results) next.set(r.campaign, r);
        return next;
      });
    } catch {
      fail("네트워크 오류로 지원서를 보내지 못했어요");
    } finally {
      setBusy("");
    }
  }

  if (!signedIn)
    return (
      <section className="cm-shell" aria-labelledby={`${id}-t`}>
        <h3 id={`${id}-t`}>내 채널에 맞는 광고 캠페인 찾기</h3>
        <p>내 YouTube 채널을 분석해 알맞은 캠페인을 추천받고 한 번에 지원할 수 있어요</p>
        <Link className="button primary" href="/login?next=/recommendations?mode=creator">로그인하고 시작하기</Link>
      </section>
    );
  if (!isCreator)
    return (
      <section className="cm-shell" aria-labelledby={`${id}-t`}>
        <h3 id={`${id}-t`}>내 채널에 맞는 광고 캠페인 찾기</h3>
        <p>인플루언서 계정에서 사용할 수 있어요. 광고주 계정은 &lsquo;광고주&rsquo; 탭에서 파트너를 찾아보세요</p>
      </section>
    );

  return (
    <section className="cm-shell" aria-labelledby={`${id}-t`}>
      <div className="cm-head">
        <p className="figma-eyebrow">CAMPAIGN MATCH</p>
        <h3 id={`${id}-t`}>내 채널에 맞는 광고 캠페인 찾기</h3>
        <p>채널의 분야, 소개글, 규모를 분석해 지금 모집 중인 캠페인 중 잘 맞는 곳을 골라드려요. 결과에서 여러 곳을 골라 한 번에 지원할 수 있어요</p>
      </div>
      <form className="cm-form" onSubmit={analyze}>
        <label htmlFor={`${id}-url`}>내 YouTube 채널 주소</label>
        <div className="cm-row">
          <input id={`${id}-url`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="youtube.com/@채널명" required maxLength={240} autoComplete="off" />
          <button className="button primary" type="submit" disabled={busy !== "" || url.trim().length < 3}>
            {busy === "match" ? "분석 중…" : "캠페인 찾기"}
          </button>
        </div>
        <small>공개된 채널 정보만 사용하고 저장하지 않아요. 무료 3회, 이후에는 <Link href="/pricing#campaign_match">AI 맞춤 추천권</Link>이 필요해요</small>
      </form>
      {error && (
        <p className="cm-error" role="alert" tabIndex={-1} ref={alertRef}>
          {error.text} {error.pricing && <Link href={`/pricing#${error.pricing}`}>요금제 보기</Link>}
        </p>
      )}
      {busy === "match" && <AiWait phase="lookup" label="AI가 내 채널에 맞는 캠페인을 고르는 중" />}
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
                  const result = results.get(m.id);
                  const done = sentIds.has(m.id);
                  return (
                    <li key={m.id} className={done ? "is-done" : undefined}>
                      <label className="cm-pick">
                        <input type="checkbox" checked={selected.has(m.id) || done} disabled={done || busy === "send"} onChange={() => toggle(m.id)} aria-label={`${m.campaign.brand} ${m.campaign.title} 선택`} />
                      </label>
                      <div className="cm-body">
                        <div className="cm-meta">{m.campaign.brand} · {m.campaign.category} · {m.campaign.format}</div>
                        <strong>{m.campaign.title}</strong>
                        <div className="cm-meta">{m.campaign.product} · 예산 {won(m.campaign.budget)} · {dday(m.campaign.deadline)}</div>
                        {m.aiReason && <p className="cm-aireason"><b>AI 추천</b> {m.aiReason}</p>}
                        <ul className="cm-reasons">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                        {result && <p className={result.ok ? "cm-ok" : "cm-bad"} role="status">{result.ok ? "✓ " : "✕ "}{result.message}</p>}
                      </div>
                      <div className="cm-score" aria-label={`적합도 ${m.score}점`}>
                        <b>{m.score}</b><small>적합도</small>
                        <Link href={`/jobs/${m.id}`} target="_blank" rel="noopener">상세 보기</Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="cm-send">
                <label htmlFor={`${id}-pitch`}>지원 메시지 <small>({"{채널} {브랜드} {캠페인} {상품}"}은 캠페인마다 자동으로 바뀌어요)</small></label>
                <textarea id={`${id}-pitch`} value={pitch} onChange={(e) => setPitch(e.target.value)} rows={5} maxLength={1900} />
                <div className="cm-actions">
                  <span>{pending.length}건 선택 · 한 번에 최대 {MAX_BATCH}건</span>
                  <button className="button primary" type="button" onClick={sendAll} disabled={busy !== "" || pending.length === 0 || pitch.trim().length < 5}>
                    {busy === "send" ? "보내는 중…" : `선택한 ${pending.length}건 일괄 지원`}
                  </button>
                </div>
                <small>무료 1회, 이후에는 <Link href="/pricing#bulk_apply">캠페인 일괄 지원권</Link>이 필요해요. 지원서는 캠페인별로 접수되며 워크스페이스에서 확인·취소할 수 있어요</small>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
